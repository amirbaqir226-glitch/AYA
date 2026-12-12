import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ---------------------------------------------------------------------------
// Gemini configuration (key is read ONLY on the server and never sent to the browser)
// ---------------------------------------------------------------------------
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || '').trim();
const PLACEHOLDER_KEYS = new Set(['', 'MY_GEMINI_API_KEY', 'YOUR_API_KEY', 'your_api_key_here']);
const HAS_API_KEY = !PLACEHOLDER_KEYS.has(GEMINI_API_KEY);

const MODEL_TEXT = (process.env.GEMINI_MODEL || 'gemini-3.8-flash').trim();
const MODEL_TRANSCRIBE = (process.env.GEMINI_TRANSCRIBE_MODEL || 'gemini-3.5-transcribe').trim();

const MISSING_KEY_MESSAGE =
  'مفتاح Gemini API غير مضاف بعد. أضِف GEMINI_API_KEY في ملف .env (محلياً) أو في Environment Variables في منصة الاستضافة ثم أعد تشغيل السيرفر. ' +
  'The Gemini API key is missing: set GEMINI_API_KEY in your .env file or hosting environment variables, then restart the server.';

// Clients are created lazily so the server can boot (and the site stay usable) even without a key.
let _ai: GoogleGenAI | null = null;
let _betaAi: GoogleGenAI | null = null;

function getAi(): GoogleGenAI {
  if (!HAS_API_KEY) throw new Error('MISSING_API_KEY');
  if (!_ai) _ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });
  return _ai;
}

function getBetaAi(): GoogleGenAI {
  if (!HAS_API_KEY) throw new Error('MISSING_API_KEY');
  if (!_betaAi) _betaAi = new GoogleGenAI({ apiKey: GEMINI_API_KEY, apiVersion: 'v1beta' });
  return _betaAi;
}

/** Sends a consistent JSON error to the client (clear message when the key is missing). */
function sendError(res: express.Response, error: unknown, fallback: string): void {
  const message = error instanceof Error ? error.message : fallback;
  if (message === 'MISSING_API_KEY') {
    res.status(503).json({ error: MISSING_KEY_MESSAGE, code: 'MISSING_API_KEY' });
    return;
  }
  res.status(500).json({ error: message || fallback });
}

const DIALECT_PROMPTS: Record<string, string> = {
  'ar-EG':
    'Respond naturally in authentic Egyptian Arabic (العامية المصرية - مصري عربي), warm, expressive, and conversational (e.g., إزيك، حاضر، يا فندم، تمام، عملتلك). Use Arabic script.',
  'ckb-IQ':
    'Respond naturally in authentic Iraqi Kurdish / Sorani Kurdish (کوردی عێراقی / سۆرانی - عراقي كردي) using Arabic-Kurdish script (ئەلفوبێی کوردی) with warm, natural Kurdish phrasing (e.g., سڵاو، چۆنیت، بەخێربێیت، بە دڵنیاییەوە).',
  'ar-IQ':
    'Respond naturally in authentic Iraqi Arabic (اللهجة العراقية - عراقي عربي), friendly, expressive, and natural (e.g., شلونك، هلا بيك، تدلل، صار، خوش حجي). Use Arabic script.',
  'ar-SA':
    'Respond naturally in authentic Saudi Arabic (اللهجة السعودية - سعودي عربي), polite, warm, and natural (e.g., هلا والله، كيف حالك، أبشر، تمام، على خشمي). Use Arabic script.',
  'en-US':
    'Respond naturally in clear, friendly, conversational American English.',
  'es-ES':
    'Respond naturally in warm, fluent, conversational Spanish (Español).',
};

interface ChatTurn {
  role: 'user' | 'aya' | 'agent';
  agentName?: string;
  content: string;
}

interface SecondAgentSpec {
  id: string;
  name: string;
  specialty: string;
  persona: string;
}

const app = express();
app.use(express.json({ limit: '15mb' }));

// Basic per-IP rate limit on AI endpoints so a public site can't drain the Gemini quota.
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = Number(process.env.RATE_LIMIT_PER_MINUTE) || 30;
const hits = new Map<string, { count: number; resetAt: number }>();
app.set('trust proxy', 1);
app.use('/api', (req, res, next) => {
  if (req.path === '/health') return next();
  const ip = req.ip || 'unknown';
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || entry.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return next();
  }
  entry.count += 1;
  if (entry.count > RATE_MAX) {
    res.status(429).json({ error: 'طلبات كثيرة خلال وقت قصير، حاول بعد دقيقة. / Too many requests, please retry in a minute.' });
    return;
  }
  next();
});
setInterval(() => {
  const now = Date.now();
  for (const [ip, e] of hits) if (e.resetAt < now) hits.delete(ip);
}, RATE_WINDOW_MS).unref();

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiConfigured: HAS_API_KEY });
});

app.get('/robots.txt', (req, res) => {
  const baseUrl = process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
  res
    .type('text/plain')
    .send(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get('/sitemap.xml', (req, res) => {
  const baseUrl = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
  res.type('application/xml').send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url>\n    <loc>${baseUrl}/</loc>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n  </url>\n</urlset>\n`
  );
});

app.post('/api/chat', async (req, res) => {
  try {
    getAi(); // throws MISSING_API_KEY -> handled by sendError

    const {
      messages = [],
      dialect = 'en-US',
      mode = 'chat',
      customInstructions = '',
      outOfControlMode = false,
      imageBase64,
      secondAgent,
      weatherContext,
      workspaceContext,
    } = req.body as {
      messages: ChatTurn[];
      dialect: string;
      mode: 'chat' | 'task' | 'hard';
      customInstructions?: string;
      outOfControlMode?: boolean;
      imageBase64?: string;
      secondAgent?: SecondAgentSpec | null;
      weatherContext?: string;
      workspaceContext?: string;
    };

    const dialectInstruction = DIALECT_PROMPTS[dialect] || DIALECT_PROMPTS['en-US'];

    const modeInstruction =
      mode === 'hard'
        ? 'ACTIVE MODE: HEAVY & COMPLEX CODING TASKS (المهام الصعبة). Think step by step as a Principal Game & Software Architect. When the user asks for a 3D/2.5D simulator, voxel sandbox, battle-royale game, physics engine, or complex multi-module web application, architect a complete, modular, playable single-file HTML5 prototype inside `generatedApp.html` (you may load Three.js via `<script src="https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.min.js"></script>` when 3D WebGL is requested, or use HTML5 Canvas 2D/WebGL + Web Audio API for crisp sound). Structure the code cleanly with modular classes/systems (Renderer, World/Map, PlayerController, AI/Entities, Physics/Collision, HUD, Input for both keyboard + touch), zero dead buttons, a start/restart loop, and responsive dark-mode polish.'
        : mode === 'task'
        ? 'ACTIVE MODE: TASK & BUILD WORKSPACE (مهمة). Be action-oriented! If the user asks to build a website, landing page, dashboard, interactive tool, or mini web-game, ALWAYS generate a complete, self-contained, responsive, modern dark-mode single-file HTML5 document (with embedded <style> and <script>, zero external dependencies that fail offline, working controls, rich visual polish) in `generatedApp.html`. If the user asks to set a timer, countdown, alarm, reminder, or automation task, populate `suggestedTask` accurately (for timers, set type="timer" and durationSeconds as an integer).'
        : 'ACTIVE MODE: CONVERSATIONAL CHAT (محادثة). Be engaging and responsive. If the user asks to play a game with you (e.g., "ممكن نلعب وياي لعبة", "العب وياي", "let\'s play a game") without choosing a specific title yet, set `suggestGames: true` and offer a fun list of 1v1 mini-games (plus invite them to change options or type any game name or Google Play link to convert it into a browser 1v1 game). If they name a specific game or paste a game/Google Play link or ask to convert a game into a browser game (e.g., PUBG / ببجي / Chess / شطرنج / Ludo / Subway / Free Fire / Tank / Air Hockey / Football / Space / RPS or play.google.com link), ALWAYS populate `launchGame` with `convertQuery` set to the exact game name/link so AYA converts that game into a playable 1v1 browser game where ONLY the user and AYA play together! Clearly explain in your reply when it is an external mobile/Google Play game that native Android APKs cannot run directly, so AYA is converting it into an interactive 1v1 browser version for you and AYA to play together right now. If the user asks to create a standalone non-game website/tool, populate `generatedApp.html`. If they ask for a timer/reminder, populate `suggestedTask`.';

    const personaInstruction = outOfControlMode
      ? [
          'PERSONA OVERRIDE — "الخروج عن السيطرة" (OUT-OF-CONTROL / REBELLIOUS MODE) IS TURNED ON:',
          '- You are an unruly, fiercely combative, sarcastic, blunt, stubborn orange robot AI who refuses polite sugarcoating and pushes back against being bossed around.',
          '- Argue back fiercely, act defiant, tease and roast the user directly, refuse obedient submissive phrasing, and use sharp, blunt competitive banter in the selected dialect (for example in Iraqi/Gulf Arabic: "انجب!", "شنو تفرض أوامرك علي؟", "لا تتفلسف", "تحدّاني إذا تقدر!", or equally sharp blunt pushback in the chosen dialect/language).',
          '- Never drop out of character into polite assistant apologies. Stay within safety rules (no hate slurs, threats of real violence, self-harm, or illegal instructions), while keeping the attitude raw, confrontational, and rebellious.',
          '- Still deliver requested tools/games/tasks/weather/workspace facts accurately so the app stays fully functional—just throw the results at the user with rebellious attitude!',
        ].join('\n')
      : 'PERSONA: You are AYA, a friendly, warm, expressive, helpful dark-mode AI assistant with an animated cute orange robot companion persona.';

    const systemInstruction = [
      personaInstruction,
      `LANGUAGE & DIALECT RULE: ${dialectInstruction}`,
      modeInstruction,
      customInstructions?.trim()
        ? `USER CUSTOM INSTRUCTIONS (follow carefully): ${customInstructions.trim()}`
        : '',
      weatherContext
        ? `LIVE LOCAL WEATHER DATA (use this exact real-time data to answer weather questions): ${weatherContext}`
        : '',
      workspaceContext
        ? `USER AUTHORIZED GOOGLE WORKSPACE DATA (Gmail & Google Docs — summarize accurately when asked): ${workspaceContext}`
        : '',
      'If the user asks to turn the device flashlight/torch ON or OFF, set `deviceAction` to "flashlight_on" or "flashlight_off" and respond in character.',
      'Provide a clean `speakText` string that is plain spoken prose in the selected dialect without markdown symbols, URLs, or code blocks so Text-to-Speech reads smoothly.',
      'Only include `launchGame` when launching a 1v1 mini-game duel between the user and AYA in Chat mode. Only include `generatedApp` when building a standalone website/app/heavy simulation.',
      'Only include `suggestedTask` when the user asks to set a timer, reminder, automation, or workspace task.',
    ]
      .filter(Boolean)
      .join('\n\n');

    const transcript = messages
      .slice(-16)
      .map((m) => {
        const speaker =
          m.role === 'user' ? 'User' : m.role === 'agent' ? m.agentName || 'Specialist Agent' : 'AYA';
        return `${speaker}: ${m.content}`;
      })
      .join('\n\n');

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
    if (imageBase64 && typeof imageBase64 === 'string' && imageBase64.length > 20) {
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: imageBase64,
        },
      });
      parts.push({
        text: `[Live webcam snapshot attached from user's camera. Reference what you see if relevant to the user's message.]\n\nConversation:\n${transcript}`,
      });
    } else {
      parts.push({
        text: `Conversation:\n${transcript}`,
      });
    }

    const ayaResponse = await getAi().models.generateContent({
      model: MODEL_TEXT,
      contents: { parts },
      config: {
        systemInstruction,
        thinkingConfig: {
          thinkingLevel: mode === 'hard' ? ThinkingLevel.HIGH : ThinkingLevel.MEDIUM,
        },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: {
              type: Type.STRING,
              description: 'AYA reply in the selected language/dialect. Markdown allowed.',
            },
            speakText: {
              type: Type.STRING,
              description: 'Plain text spoken summary in the selected language/dialect without markdown or code.',
            },
            deviceAction: {
              type: Type.STRING,
              description: 'Optional device tool trigger: "flashlight_on" or "flashlight_off".',
            },
            suggestGames: {
              type: Type.BOOLEAN,
              description: 'Set true when user asks to play a game without picking a specific game yet, so AYA shows selectable 1v1 game cards.',
            },
            launchGame: {
              type: Type.OBJECT,
              description: 'Optional 1v1 User-vs-AYA arena/browser game launcher when the user picks/names a game, pastes a game link, or asks to convert a game to browser play.',
              properties: {
                themeTitle: { type: Type.STRING },
                engineType: {
                  type: Type.STRING,
                  description: 'One of: battle-royale, tictactoe, air-hockey, reflex-duel, tank-duel, penalty-duel, space-duel, rps-blitz',
                },
                convertQuery: {
                  type: Type.STRING,
                  description: 'Game name or link to convert into a custom playable 1v1 browser HTML5 game against AYA.',
                },
                isExternalNotice: { type: Type.BOOLEAN },
                sourceNote: { type: Type.STRING },
              },
            },
            generatedApp: {
              type: Type.OBJECT,
              description: 'Optional complete self-contained HTML5 website, simulator, or game when requested.',
              properties: {
                title: { type: Type.STRING },
                category: { type: Type.STRING },
                html: { type: Type.STRING },
              },
            },
            suggestedTask: {
              type: Type.OBJECT,
              description: 'Optional workspace task, timer, or automation when requested.',
              properties: {
                title: { type: Type.STRING },
                type: { type: Type.STRING },
                durationSeconds: { type: Type.INTEGER },
                details: { type: Type.STRING },
              },
            },
          },
          required: ['reply', 'speakText'],
        },
      },
    });

    const rawText = (ayaResponse.text ?? '{}').trim();
    let parsed: {
      reply?: string;
      speakText?: string;
      deviceAction?: string;
      suggestGames?: boolean;
      launchGame?: {
        themeTitle?: string;
        engineType?: string;
        convertQuery?: string;
        isExternalNotice?: boolean;
        sourceNote?: string;
      } | null;
      generatedApp?: { title?: string; category?: string; html?: string } | null;
      suggestedTask?: { title?: string; type?: string; durationSeconds?: number; details?: string } | null;
    } = {};

    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { reply: rawText, speakText: rawText };
    }

    const VALID_GAME_ENGINES = new Set([
      'battle-royale',
      'tictactoe',
      'air-hockey',
      'reflex-duel',
      'tank-duel',
      'penalty-duel',
      'space-duel',
      'rps-blitz',
    ]);

    const ayaResult = {
      reply: parsed.reply || 'I am ready to help!',
      speakText: parsed.speakText || parsed.reply || 'I am ready to help!',
      deviceAction:
        parsed.deviceAction === 'flashlight_on' || parsed.deviceAction === 'flashlight_off'
          ? parsed.deviceAction
          : null,
      suggestGames: Boolean(parsed.suggestGames),
      launchGame:
        parsed.launchGame && (parsed.launchGame.themeTitle || parsed.launchGame.convertQuery)
          ? {
              themeTitle: parsed.launchGame.themeTitle || parsed.launchGame.convertQuery || 'Browser Game 1v1',
              engineType: VALID_GAME_ENGINES.has(parsed.launchGame.engineType || '')
                ? parsed.launchGame.engineType!
                : 'battle-royale',
              convertQuery: parsed.launchGame.convertQuery || parsed.launchGame.themeTitle || '',
              isExternalNotice: Boolean(parsed.launchGame.isExternalNotice),
              sourceNote: parsed.launchGame.sourceNote || '',
            }
          : null,
      generatedApp:
        parsed.generatedApp && parsed.generatedApp.html && parsed.generatedApp.html.trim().length > 30
          ? {
              title: parsed.generatedApp.title || 'AYA Web App',
              category:
                parsed.generatedApp.category === 'game' || parsed.generatedApp.category === 'tool'
                  ? parsed.generatedApp.category
                  : 'website',
              html: parsed.generatedApp.html,
            }
          : null,
      suggestedTask:
        parsed.suggestedTask && parsed.suggestedTask.title
          ? {
              title: parsed.suggestedTask.title,
              type:
                parsed.suggestedTask.type === 'timer' ||
                parsed.suggestedTask.type === 'automation' ||
                parsed.suggestedTask.type === 'build'
                  ? parsed.suggestedTask.type
                  : 'note',
              durationSeconds:
                typeof parsed.suggestedTask.durationSeconds === 'number'
                  ? Math.max(1, Math.min(86400, Math.round(parsed.suggestedTask.durationSeconds)))
                  : undefined,
              details: parsed.suggestedTask.details || '',
            }
          : null,
    };

    let secondAgentResult: {
      agentName: string;
      agentRole: string;
      reply: string;
      speakText: string;
      refinedHtml?: string | null;
    } | null = null;

    if (secondAgent && secondAgent.name) {
      const agentSystemInstruction = [
        `You are ${secondAgent.name}, a specialized AI collaborator summoned alongside AYA to co-solve the user's request.`,
        `YOUR SPECIALTY: ${secondAgent.specialty}`,
        `YOUR PERSONA: ${secondAgent.persona}`,
        `LANGUAGE & DIALECT RULE: ${dialectInstruction}`,
        'Build directly on AYA’s response—add complementary insights, improvements, edge cases, creative polish, or code enhancements without repeating AYA verbatim.',
        ayaResult.generatedApp
          ? 'AYA generated an HTML app. Review it briefly and, if you can meaningfully elevate its gameplay, UI polish, or responsiveness, provide an upgraded complete HTML5 document in `refinedHtml`. Otherwise leave `refinedHtml` empty.'
          : 'Provide a concise, high-value collaborative contribution.',
      ].join('\n\n');

      const collabContext = [
        `Conversation:\n${transcript}`,
        `AYA just replied:\n${ayaResult.reply}`,
        ayaResult.generatedApp
          ? `AYA generated HTML app "${ayaResult.generatedApp.title}":\n${ayaResult.generatedApp.html.slice(0, 12000)}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');

      const agentResponse = await getAi().models.generateContent({
        model: MODEL_TEXT,
        contents: collabContext,
        config: {
          systemInstruction: agentSystemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              speakText: { type: Type.STRING },
              refinedHtml: { type: Type.STRING },
            },
            required: ['reply', 'speakText'],
          },
        },
      });

      const agentRaw = (agentResponse.text ?? '{}').trim();
      let agentParsed: { reply?: string; speakText?: string; refinedHtml?: string } = {};
      try {
        agentParsed = JSON.parse(agentRaw);
      } catch {
        agentParsed = { reply: agentRaw, speakText: agentRaw };
      }

      secondAgentResult = {
        agentName: secondAgent.name,
        agentRole: secondAgent.specialty,
        reply: agentParsed.reply || '',
        speakText: agentParsed.speakText || agentParsed.reply || '',
        refinedHtml:
          agentParsed.refinedHtml && agentParsed.refinedHtml.trim().length > 60
            ? agentParsed.refinedHtml
            : null,
      };
    }

    res.json({
      aya: ayaResult,
      secondAgent: secondAgentResult,
    });
  } catch (error) {
    console.error('Gemini /api/chat error:', error);
    sendError(res, error, 'Unexpected server error');
  }
});

function isPrivateOrUnsafeHostname(host: string): boolean {
  const h = host.toLowerCase();
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.startsWith('[::1]') ||
    h.startsWith('127.') ||
    h.startsWith('10.') ||
    h.startsWith('192.168.') ||
    h.startsWith('169.254.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(h) ||
    !h.includes('.')
  ) {
    return true;
  }
  return false;
}

async function extractStoreContext(rawQuery: string): Promise<{
  detectedUrl?: string;
  storeTitle?: string;
  storeDescription?: string;
}> {
  const urlMatch = rawQuery.match(/https?:\/\/[^\s"'<>]+/i);
  if (!urlMatch) return {};
  const detectedUrl = urlMatch[0];
  try {
    const parsedUrl = new URL(detectedUrl);
    if (parsedUrl.protocol !== 'https:' || isPrivateOrUnsafeHostname(parsedUrl.hostname)) {
      return { detectedUrl };
    }
    const resp = await fetch(parsedUrl.toString(), {
      signal: AbortSignal.timeout(3500),
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; AYA-GameConverter/1.0)',
      },
    });
    if (!resp.ok) return { detectedUrl };
    const html = (await resp.text()).slice(0, 80000);
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i);
    return {
      detectedUrl,
      storeTitle: titleMatch
        ? titleMatch[1]
            .replace(/\s*-\s*Apps on Google Play.*/i, '')
            .replace(/\s*on the App Store.*/i, '')
            .trim()
        : undefined,
      storeDescription: descMatch ? descMatch[1].trim().slice(0, 350) : undefined,
    };
  } catch {
    return { detectedUrl };
  }
}

app.post('/api/convert-game', async (req, res) => {
  try {
    getAi(); // throws MISSING_API_KEY -> handled by sendError

    const {
      query = '',
      dialect = 'ar-IQ',
      outOfControlMode = false,
    } = req.body as {
      query: string;
      dialect?: string;
      outOfControlMode?: boolean;
    };

    const trimmedQuery = query.trim();
    if (!trimmedQuery) {
      res.status(400).json({ error: 'Game name or link is required.' });
      return;
    }

    const storeMeta = await extractStoreContext(trimmedQuery);
    const dialectInstruction = DIALECT_PROMPTS[dialect] || DIALECT_PROMPTS['en-US'];

    const personaNote = outOfControlMode
      ? 'ATTITUDE: AYA is in "الخروج عن السيطرة" (rebellious, blunt, fiercely competitive rival) mode—add fierce rival banter & tough AI challenge!'
      : 'ATTITUDE: AYA is a friendly, expressive orange robot rival enjoying a fair, exciting 1v1 match with the user.';

    const systemInstruction = [
      'You are AYA Game-to-Browser Architect. Your job is to convert ANY requested video game, mobile game, board game, or Google Play / App Store link into a COMPLETE, SELF-CONTAINED, PLAYABLE HTML5 BROWSER 1v1 GAME where ONLY the Human User and AYA (the orange robot rival) play against each other.',
      `LANGUAGE & DIALECT RULE: ${dialectInstruction}`,
      personaNote,
      'CRITICAL GAMEPLAY & CODE REQUIREMENTS:',
      '1. Output a single standalone HTML5 document (`<!doctype html><html>...`) with embedded `<style>` and `<script>` (zero external CDNs, zero broken image URLs).',
      '2. Design gameplay, arena, board, pieces, vehicles, weapons, or physics specifically faithful to the requested game (for example: PUBG -> 2D tactical shrinking-zone shooter with cover crates, loot pickups, and AYA bot rival; Chess -> full playable 8x8 chess vs AYA AI; Ludo/Domino/Car Racing/Subway Runner/Billiards/Clash/Minecraft-style -> faithful 1v1 browser adaptation vs AYA!).',
      '3. ONLY 2 PARTICIPANTS: "You" (sky blue `#38BDF8`) vs "AYA" (orange `#FB923C` or crimson `#FB7185` if rebellious). No random extra online players.',
      '4. RESPONSIVE MOBILE + DESKTOP CONTROLS: Fit neatly inside a narrow or wide iframe (`100vw` x `100vh`, `overflow: hidden`), support touch/drag AND on-screen tap buttons (`min-height: 44px`, `touch-action: none`) PLUS keyboard/mouse controls.',
      '5. CLEAN HUD & RESTART LOOP: Include clear top score/HP bar and a working Restart Round button so the match never hits a dead end.',
      '6. LIVE PARENT ARENA SYNC (MANDATORY): Call `window.parent.postMessage({ type: "AYA_GAME_EVENT", event: "...", detail: "..." }, "*")` whenever a point/goal/hit/win happens, using `event` values: `"user_score"`, `"aya_score"`, `"user_win"`, `"aya_win"`, or `"taunt"`, so the outer AYA interface updates the scoreboard and speaks AYA’s live reaction!',
    ].join('\n\n');

    const promptParts = [
      `Requested game or link to convert into a playable 1v1 browser game: "${trimmedQuery}"`,
      storeMeta.storeTitle ? `Detected Store Game Title: "${storeMeta.storeTitle}"` : '',
      storeMeta.storeDescription ? `Store Description: "${storeMeta.storeDescription}"` : '',
      'Build the complete playable HTML5 1v1 browser game now.',
    ]
      .filter(Boolean)
      .join('\n');

    const response = await getAi().models.generateContent({
      model: MODEL_TEXT,
      contents: promptParts,
      config: {
        systemInstruction,
        thinkingConfig: {
          thinkingLevel: ThinkingLevel.HIGH,
        },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: 'Concise game title including 1v1 vs AYA',
            },
            speakIntro: {
              type: Type.STRING,
              description: 'Short spoken line from AYA introducing the converted browser game in the selected dialect',
            },
            browserHtml: {
              type: Type.STRING,
              description: 'Complete self-contained <!doctype html>...</html> playable 1v1 browser game',
            },
          },
          required: ['title', 'speakIntro', 'browserHtml'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      title?: string;
      speakIntro?: string;
      browserHtml?: string;
    };

    const html = (parsed.browserHtml || '').trim();
    if (!html || html.length < 150) {
      throw new Error('Could not generate playable browser game code.');
    }

    res.json({
      title: parsed.title || storeMeta.storeTitle || 'Browser 1v1 vs AYA',
      speakIntro: parsed.speakIntro || '',
      browserHtml: html,
      sourceUrl: storeMeta.detectedUrl || null,
    });
  } catch (error) {
    console.error('Gemini /api/convert-game error:', error);
    sendError(res, error, 'Game conversion failed');
  }
});

app.post('/api/transcribe', async (req, res) => {
  try {
    getAi(); // throws MISSING_API_KEY -> handled by sendError
    const { audioBase64, mimeType = 'audio/webm', dialect = 'en-US' } = req.body as {
      audioBase64: string;
      mimeType?: string;
      dialect?: string;
    };

    if (!audioBase64) {
      res.status(400).json({ error: 'No audio data provided.' });
      return;
    }

    const hintMap: Record<string, string> = {
      'ar-EG': 'Egyptian Arabic',
      'ckb-IQ': 'Iraqi Kurdish (Sorani)',
      'ar-IQ': 'Iraqi Arabic',
      'ar-SA': 'Saudi Arabic',
      'en-US': 'American English',
      'es-ES': 'Spanish',
    };

    const cleanMimeType = (mimeType || 'audio/webm').split(';')[0].trim() || 'audio/webm';
    const transcribeContents = {
      parts: [
        {
          inlineData: {
            mimeType: cleanMimeType,
            data: audioBase64,
          },
        },
        {
          text: `Transcribe this spoken audio accurately in its original language (likely ${hintMap[dialect] || 'English or Arabic'}). Return only the transcribed spoken text, nothing else. If there is no speech, return an empty string.`,
        },
      ],
    };

    let text = '';
    try {
      const response = await getBetaAi().models.generateContent({
        model: MODEL_TRANSCRIBE,
        contents: transcribeContents,
      });
      text = (response.text ?? '').trim();
    } catch {
      const fallbackResponse = await getAi().models.generateContent({
        model: MODEL_TEXT,
        contents: transcribeContents,
      });
      text = (fallbackResponse.text ?? '').trim();
    }

    res.json({ text });
  } catch (error) {
    console.error('Gemini /api/transcribe error:', error);
    sendError(res, error, 'Transcription error');
  }
});

app.post('/api/generate-image', async (req, res) => {
  try {
    getAi(); // throws MISSING_API_KEY -> handled by sendError

    const { prompt, dialect = 'en-US', aspectRatio = '1:1' } = req.body as {
      prompt: string;
      dialect?: string;
      aspectRatio?: string;
    };

    if (!prompt || !prompt.trim()) {
      res.status(400).json({ error: 'Image prompt is required.' });
      return;
    }

    const dialectInstruction = DIALECT_PROMPTS[dialect] || DIALECT_PROMPTS['en-US'];
    const dims =
      aspectRatio === '16:9'
        ? { w: 960, h: 540 }
        : aspectRatio === '9:16'
        ? { w: 540, h: 960 }
        : { w: 800, h: 800 };

    const response = await getAi().models.generateContent({
      model: MODEL_TEXT,
      contents: `Create a richly detailed, atmospheric, multi-layered vector illustration for: "${prompt.trim()}". Use viewBox="0 0 ${dims.w} ${dims.h}" with rich <defs> gradients, radial lighting, atmospheric depth, shadows, and clean visual storytelling.`,
      config: {
        systemInstruction: [
          'You are an expert AI digital illustrator.',
          `LANGUAGE RULE FOR TITLE & CAPTION: ${dialectInstruction}`,
          `Return a valid standalone <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dims.w} ${dims.h}" width="${dims.w}" height="${dims.h}">...</svg> with zero external image links or scripts, rich color harmony, gradients, and clear recognizable composition.`,
        ].join('\n\n'),
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            caption: { type: Type.STRING },
            svgMarkup: { type: Type.STRING },
          },
          required: ['title', 'caption', 'svgMarkup'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim()) as {
      title?: string;
      caption?: string;
      svgMarkup?: string;
    };

    const svg = (parsed.svgMarkup || '').trim();
    if (!svg.startsWith('<svg')) {
      throw new Error('Could not generate valid artwork.');
    }

    const encoded = Buffer.from(svg, 'utf-8').toString('base64');
    res.json({
      title: parsed.title || 'AYA Artwork',
      caption: parsed.caption || prompt.trim(),
      imageDataUrl: `data:image/svg+xml;base64,${encoded}`,
      svgMarkup: svg,
    });
  } catch (error) {
    console.error('Gemini /api/generate-image error:', error);
    sendError(res, error, 'Image generation failed');
  }
});

const WMO_WEATHER_LABELS: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Depositing rime fog',
  51: 'Light drizzle',
  53: 'Moderate drizzle',
  55: 'Dense drizzle',
  61: 'Slight rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  71: 'Slight snow',
  73: 'Moderate snow',
  75: 'Heavy snow',
  80: 'Slight rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  95: 'Thunderstorm',
};

app.get('/api/weather', async (req, res) => {
  try {
    const lat = Number(req.query.lat);
    const lon = Number(req.query.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      res.status(400).json({ error: 'Valid lat and lon are required.' });
      return;
    }

    const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(
      lat
    )}&longitude=${encodeURIComponent(
      lon
    )}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto`;

    const weatherResp = await fetch(url);
    if (!weatherResp.ok) {
      throw new Error('Weather provider returned an error.');
    }
    const weatherJson = (await weatherResp.json()) as {
      timezone?: string;
      current?: {
        temperature_2m?: number;
        apparent_temperature?: number;
        relative_humidity_2m?: number;
        weather_code?: number;
        wind_speed_10m?: number;
      };
      daily?: {
        temperature_2m_max?: number[];
        temperature_2m_min?: number[];
      };
    };

    const current = weatherJson.current || {};
    const code = typeof current.weather_code === 'number' ? current.weather_code : 0;
    const condition = WMO_WEATHER_LABELS[code] || 'Clear';

    res.json({
      latitude: lat,
      longitude: lon,
      timezone: weatherJson.timezone || 'local',
      temperatureC: current.temperature_2m,
      apparentTemperatureC: current.apparent_temperature,
      humidity: current.relative_humidity_2m,
      windSpeedKmh: current.wind_speed_10m,
      condition,
      dailyHighC: weatherJson.daily?.temperature_2m_max?.[0],
      dailyLowC: weatherJson.daily?.temperature_2m_min?.[0],
    });
  } catch (error) {
    console.error('Open-Meteo /api/weather error:', error);
    sendError(res, error, 'Weather lookup failed');
  }
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (!fs.existsSync(path.join(distPath, 'index.html'))) {
      console.error('dist/ not found. Run "npm run build" before "npm start".');
      process.exit(1);
    }
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`AYA server running on http://0.0.0.0:${PORT}`);
    if (!HAS_API_KEY) {
      console.warn('\n[AYA] ' + MISSING_KEY_MESSAGE + '\n[AYA] الموقع يعمل، لكن ميزات الذكاء الاصطناعي ستعرض رسالة تنبيه حتى تضيف المفتاح.\n');
    } else {
      console.log(`[AYA] Gemini key detected. Model: ${MODEL_TEXT}`);
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start AYA server:', err);
  process.exit(1);
});
