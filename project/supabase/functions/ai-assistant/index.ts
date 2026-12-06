// AI assistant proxy for KrishiMitra. Calls a language model using a
// server-side secret (AI_API_KEY) so the key is never exposed to the browser.
// Falls back to a friendly message when no key is configured.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Client-Info, Apikey',
};

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method !== 'POST') {
      return json({ error: 'Method not allowed' }, 405);
    }

    const { messages } = await req.json();
    if (!Array.isArray(messages) || messages.length === 0) {
      return json({ error: 'Invalid request body' }, 400);
    }

    const apiKey = Deno.env.get('AI_API_KEY');
    if (!apiKey) {
      return json({ available: false, reply: null });
    }

    const systemPrompt =
      'You are the KrishiMitra AI assistant, a helpful farming support agent for Indian farmers. ' +
      'Answer in simple, easy-to-understand language. Help with crops, sowing seasons, soil types, ' +
      'fertilizers, crop diseases, weather guidance and reporting problems. Keep answers short and practical. ' +
      'Always remind farmers that disease identification from photos is preliminary and they should confirm ' +
      'with local agricultural experts before spraying.';

    // OpenAI-compatible chat completions endpoint.
    const aiRes = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'system', content: systemPrompt }, ...messages.slice(-10)],
        max_tokens: 500,
        temperature: 0.6,
      }),
    });

    if (!aiRes.ok) {
      return json({ available: false, reply: null });
    }

    const data = await aiRes.json();
    const reply = data?.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || reply.length === 0) {
      return json({ available: false, reply: null });
    }

    return json({ available: true, reply });
  } catch (_err) {
    return json({ available: false, reply: null });
  }
});
