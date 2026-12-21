# Retirement Monte Carlo

**How to use it, what each field means, and disclaimers:** see [GUIDE.md](GUIDE.md).

## הרצה מקומית (VS Code / טרמינל)

1. פתחו את התיקייה הזו ב-VS Code (`File → Open Folder`).
2. פתחו טרמינל (`Terminal → New Terminal`) וודאו שאתם בתוך התיקייה הזו.
3. הריצו:
   ```
   npm install
   ```
4. אחרי שההתקנה מסתיימת, הריצו:
   ```
   npm run dev
   ```
5. הטרמינל יציג כתובת מקומית (בדרך כלל `http://localhost:5173`) — פתחו אותה בדפדפן.
6. כל שינוי שתשמרו בקובץ `src/MonteCarloRetirement.jsx` יתעדכן אוטומטית בדפדפן.

דורש Node.js מותקן במחשב (גרסה 20.19 ומעלה). אם אין לכם — הורידו מ-https://nodejs.org

## Running locally (VS Code / terminal)

1. Open this folder in VS Code (`File → Open Folder`).
2. Open a terminal (`Terminal → New Terminal`) inside this folder.
3. Run:
   ```
   npm install
   ```
4. Once installed, run:
   ```
   npm run dev
   ```
5. The terminal will show a local address (usually `http://localhost:5173`) — open it in your browser.
6. Any edit you save in `src/MonteCarloRetirement.jsx` will hot-reload in the browser automatically.

Requires Node.js installed (v20.19 or newer). If you don't have it: https://nodejs.org

## Build for production
```
npm run build
```
Output goes to the `dist/` folder — a static site you can host anywhere.
