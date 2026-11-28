// Server-safe: used by app/layout.tsx (theme.ts is a client module).
const KEY = "fs.theme";

/** Inline script for <head>: sets the class before first paint (no flash). */
export const THEME_BOOT = `try{var p=localStorage.getItem("${KEY}");var d=p==="dark"||(p!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);if(d){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark"}}catch(e){}`;
