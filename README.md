---
title: AYA AI Assistant
emoji: 🤖
colorFrom: yellow
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
---

# AYA — AI Assistant

React + Vite + TypeScript (واجهة) / Express (سيرفر) / Firebase (اختياري) / Gemini API.

## التشغيل محلياً
```bash
npm install
cp .env.example .env     # ثم ضع المفتاح داخل .env
npm run dev              # http://localhost:3000
```

## وين أضع مفتاح Gemini؟
في ملف `.env` بجذر المشروع (أو Environment Variables في الاستضافة):
```
GEMINI_API_KEY=ضع_المفتاح_هنا
```
- المفتاح يُقرأ **في السيرفر فقط** ولا يصل للمتصفح. لا تستخدم بادئة `VITE_` لأنها تُدمج في ملفات الموقع العامة وتكشف المفتاح.
- من دون مفتاح: الموقع يفتح ويعمل، وأي ميزة ذكاء اصطناعي تعرض رسالة واضحة تطلب إضافته. `GET /api/health` يعرض `aiConfigured`.
- إعدادات اختيارية: `GEMINI_MODEL`, `GEMINI_TRANSCRIBE_MODEL`, `APP_URL`, `RATE_LIMIT_PER_MINUTE`.

## النشر
```bash
npm install
npm run build
npm start        # NODE_ENV=production، يخدم dist + الـ API على PORT
```
يحتاج استضافة Node (Render / Railway / Fly.io / Cloud Run / VPS) وليس استضافة ملفات ثابتة فقط، لأن `/api/*` يعمل على Express.

## وضع الضيف وتسجيل الدخول الاختياري
- الموقع يفتح مباشرة بدون تسجيل؛ بيانات الضيف تُحفظ في `localStorage`.
- تسجيل الدخول بجوجل اختياري للمزامنة ولا يطلب إلا الصلاحيات الأساسية. ربط Gmail/Docs زر منفصل داخل الإعدادات.
- عند تسجيل الدخول تُدمج بيانات الضيف مع السحابة ولا تُحذف.
- لكي يعمل تسجيل الدخول على نطاقك: Firebase Console → Authentication → Settings → Authorized domains → أضف نطاقك.
- انشر `firestore.rules` على مشروع Firebase الخاص بك.
