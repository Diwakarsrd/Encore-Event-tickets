const API=import.meta.env.VITE_API_URL||"http://localhost:8000";
export function token(){return localStorage.getItem("token")}
export async function request(path,options={}){const res=await fetch(`${API}${path}`,{...options,headers:{"Content-Type":"application/json",...(token()?{Authorization:`Bearer ${token()}`}:{ }),...options.headers}});if(!res.ok){const body=await res.json().catch(()=>({}));throw new Error(body.detail||"Something went wrong")}if(res.status===204)return null;return res.json()}
