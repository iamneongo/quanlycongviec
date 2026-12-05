import { randomUUID } from "node:crypto";
import { getPool } from "@/lib/db";
import { AssistantError } from "@/lib/workAssistant";
import type { AssistantMessage, AssistantReference } from "@/types/assistant";

export function aiEnabled(){return process.env.AI_ENABLED==="true";}
export function aiLimit(name:string,fallback:number){const value=Number(process.env[name]);return Number.isSafeInteger(value)&&value>0?value:fallback;}
export async function ensureAssistantTables(){
  const client=await getPool().connect();
  try{await client.query(`CREATE TABLE IF NOT EXISTS ai_messages(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,scope TEXT NOT NULL,
    role TEXT NOT NULL,content TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    ALTER TABLE ai_messages ADD COLUMN IF NOT EXISTS task_references JSONB NOT NULL DEFAULT '[]'::jsonb;
    ALTER TABLE ai_messages ADD COLUMN IF NOT EXISTS reply_source TEXT NOT NULL DEFAULT 'ai';
    CREATE INDEX IF NOT EXISTS ai_messages_user_idx ON ai_messages(user_id,created_at);
    CREATE TABLE IF NOT EXISTS ai_usage(day TEXT NOT NULL,subject TEXT NOT NULL,calls INT NOT NULL DEFAULT 0,PRIMARY KEY(day,subject));
    CREATE TABLE IF NOT EXISTS ai_jobs(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,state TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),expires_at TIMESTAMPTZ NOT NULL);
    CREATE TABLE IF NOT EXISTS ai_audit(id TEXT PRIMARY KEY,user_id TEXT NOT NULL,model TEXT NOT NULL,outcome TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
    CREATE TABLE IF NOT EXISTS ai_provider_state(id BOOLEAN PRIMARY KEY DEFAULT TRUE, retry_at TIMESTAMPTZ NOT NULL);
    DELETE FROM ai_messages WHERE created_at<NOW()-INTERVAL '30 days';
    DELETE FROM ai_audit WHERE created_at<NOW()-INTERVAL '30 days';
    DELETE FROM ai_usage WHERE day<to_char(NOW()-INTERVAL '30 days','YYYY-MM-DD');`);}finally{client.release();}
}
export async function chatHistory(userId:string,scope:string):Promise<AssistantMessage[]> {
  await ensureAssistantTables();
  const result=await getPool().query<AssistantMessage>(`SELECT id,role,content,created_at AS "createdAt",task_references AS "references",reply_source AS source FROM
    (SELECT * FROM ai_messages WHERE user_id=$1 AND scope=$2 ORDER BY created_at DESC,id DESC LIMIT 40) m ORDER BY created_at,id`,[userId,scope]);
  return result.rows;
}
export async function saveChat(userId:string,scope:string,question:string,answer:string,model:string,outcome:string,references:AssistantReference[]=[],source:"ai"|"workspace"="ai"){
  const client=await getPool().connect();
  try{await client.query("BEGIN");
    const assistantId=randomUUID();
    await client.query(`INSERT INTO ai_messages(id,user_id,scope,role,content,created_at) VALUES($1,$2,$3,'user',$4,NOW()),($5,$2,$3,'assistant',$6,NOW()+INTERVAL '1 millisecond')`,[randomUUID(),userId,scope,question,assistantId,answer]);
    await client.query("UPDATE ai_messages SET task_references=$2::jsonb,reply_source=$3 WHERE id=$1",[assistantId,JSON.stringify(references),source]);
    await client.query("INSERT INTO ai_audit(id,user_id,model,outcome) VALUES($1,$2,$3,$4)",[randomUUID(),userId,model,outcome]);
    await client.query("COMMIT");
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
}

export async function providerCoolingDown(){return Boolean((await getPool().query("SELECT id FROM ai_provider_state WHERE id=TRUE AND retry_at>NOW()")).rows.length);}
export async function coolDownProvider(seconds=90){
  await getPool().query(`INSERT INTO ai_provider_state(id,retry_at) VALUES(TRUE,NOW()+($1::int*INTERVAL '1 second'))
    ON CONFLICT(id) DO UPDATE SET retry_at=GREATEST(ai_provider_state.retry_at,EXCLUDED.retry_at)`,[Math.min(3600,Math.max(30,seconds))]);
}

// Limits are shared across processes/redeploys. Failed provider calls consume a reservation too.
export async function reserveUsage(userId:string,question:boolean){
  const client=await getPool().connect();
  try{await client.query("BEGIN");await client.query("SELECT pg_advisory_xact_lock(724091)");
    const day=(await client.query<{day:string}>("SELECT to_char(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYY-MM-DD') AS day")).rows[0].day;
    const subject=question?`user:${userId}`:"provider";
    const limit=question?aiLimit("AI_USER_DAILY_LIMIT",10):aiLimit("AI_PROVIDER_DAILY_LIMIT",40);
    const used=await client.query<{calls:number}>("SELECT calls FROM ai_usage WHERE day=$1 AND subject=$2",[day,subject]);
    if((used.rows[0]?.calls??0)>=limit)throw new AssistantError(question?"Bạn đã dùng hết lượt hỏi hôm nay. Thống kê và danh sách việc vẫn xem được.":"Trợ lý đã hết lượt AI miễn phí hôm nay. Bạn vẫn có thể xem thống kê và mở công việc.",429);
    if(!question){
      const minute=(await client.query<{minute:string}>("SELECT to_char(NOW() AT TIME ZONE 'UTC','YYYYMMDDHH24MI') AS minute")).rows[0].minute;
      const key=`minute:${minute}`;
      const count=await client.query<{calls:number}>("SELECT calls FROM ai_usage WHERE day=$1 AND subject=$2",[day,key]);
      if((count.rows[0]?.calls??0)>=18)throw new AssistantError("Trợ lý đang giới hạn lượt theo phút. Hãy thử lại sau một phút.",429);
      await client.query(`INSERT INTO ai_usage(day,subject,calls) VALUES($1,$2,1) ON CONFLICT(day,subject) DO UPDATE SET calls=ai_usage.calls+1`,[day,key]);
    }
    await client.query(`INSERT INTO ai_usage(day,subject,calls) VALUES($1,$2,1) ON CONFLICT(day,subject) DO UPDATE SET calls=ai_usage.calls+1`,[day,subject]);
    await client.query("COMMIT");
  }catch(error){await client.query("ROLLBACK");throw error;}finally{client.release();}
}

export async function acquireAiJob(userId:string,signal:AbortSignal){
  const id=randomUUID(),deadline=Date.now()+25000;let registered=false;
  while(Date.now()<deadline&&!signal.aborted){
    const client=await getPool().connect();let active=false;
    try{await client.query("BEGIN");await client.query("SELECT pg_advisory_xact_lock(724092)");
      await client.query("DELETE FROM ai_jobs WHERE expires_at<NOW()");
      if(!registered){
        const jobs=(await client.query<{user_id:string}>("SELECT user_id FROM ai_jobs")).rows;
        if(jobs.some(job=>job.user_id===userId))throw new AssistantError("Bạn đang có một câu hỏi được xử lý. Hãy chờ kết quả.",429);
        if(jobs.length>=10)throw new AssistantError("Trợ lý đang bận. Hãy thử lại sau ít phút.",429);
        await client.query("INSERT INTO ai_jobs(id,user_id,state,expires_at) VALUES($1,$2,'queued',NOW()+INTERVAL '4 minutes')",[id,userId]);
      }
      const queue=(await client.query<{id:string;state:string}>("SELECT id,state FROM ai_jobs ORDER BY created_at,id")).rows;
      if(queue.filter(job=>job.state==="active").length<2&&queue.find(job=>job.state==="queued")?.id===id){
        await client.query("UPDATE ai_jobs SET state='active' WHERE id=$1",[id]);active=true;
      }
      await client.query("COMMIT");registered=true;
    }catch(error){await client.query("ROLLBACK");if(registered)await client.query("DELETE FROM ai_jobs WHERE id=$1",[id]);throw error;}finally{client.release();}
    if(active)return id;
    await new Promise(resolve=>setTimeout(resolve,400));
  }
  if(registered)await releaseAiJob(id);
  throw new AssistantError("Trợ lý đang bận hoặc yêu cầu đã hủy. Hãy thử lại.",429);
}
export async function releaseAiJob(id:string){await getPool().query("DELETE FROM ai_jobs WHERE id=$1",[id]);}
