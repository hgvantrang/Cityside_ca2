const pagesOrigin = 'https://hgvantrang.github.io';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/chat') {
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Not found', {status:404});
    }
    const origin = request.headers.get('Origin');
    if (origin !== pagesOrigin && origin !== url.origin) return new Response('Forbidden', {status:403});
    const headers = {'Access-Control-Allow-Origin':origin, 'Access-Control-Allow-Methods':'POST, OPTIONS',
      'Access-Control-Allow-Headers':'Content-Type', 'Cache-Control':'no-store', Vary:'Origin'};
    const reply = (data, status) => Response.json(data, {status, headers});
    if (request.method === 'OPTIONS') return new Response(null, {status:204, headers});
    if (request.method !== 'POST') return reply({error:'POST required'},405);
    if (!env.GROQ_API_KEY) return reply({error:'GROQ_API_KEY is missing on the Worker'},503);
    if (env.CHAT_LIMIT && !(await env.CHAT_LIMIT.limit({key:request.headers.get('CF-Connecting-IP') || 'unknown'})).success) {
      return reply({error:'Too many messages. Try again in a minute.'},429);
    }
    const size = Number(request.headers.get('Content-Length'));
    if (!size || size > 32768) return reply({error:'Invalid message size'},413);
    const body = await request.json().catch(() => null);
    const messages = body?.messages;
    if (!Array.isArray(messages) || !messages.length || messages.length > 9 ||
        messages.at(-1)?.role !== 'user' || messages.some(m => !['user','assistant'].includes(m?.role) ||
          typeof m.content !== 'string' || !m.content.trim() || m.content.length > 4000)) {
      return reply({error:'Invalid chat message'},400);
    }
    try {
      const result = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method:'POST', signal:AbortSignal.timeout(25000),
        headers:{Authorization:'Bearer ' + env.GROQ_API_KEY,'Content-Type':'application/json'},
        body:JSON.stringify({model:'openai/gpt-oss-20b', max_completion_tokens:450, messages:[
          {role:'system',content:"Answer in the user's language about Cityside. Use the supplied dashboard data. Scores are illustrative. Snapshot: " + JSON.stringify(body.context ?? {})},
          ...messages.map(({role,content}) => ({role,content}))
        ]})
      });
      if (!result.ok) return reply({error:'Groq HTTP ' + result.status},result.status === 429 ? 429 : 502);
      const answer = (await result.json()).choices?.[0]?.message?.content;
      if (!answer) return reply({error:'Empty Groq response'},502);
      return reply({reply:answer},200);
    } catch { return reply({error:'Groq unavailable'},502); }
  }
};
