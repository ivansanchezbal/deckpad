// Compila src/app.js a ES5 (app.js) para tabletas con navegadores antiguos.
// Uso: npm i @babel/core @babel/preset-env regenerator-runtime && node build.js
const fs = require("fs");
const path = require("path");
const mods = process.env.BABEL_DIR || path.join(__dirname, "node_modules");
const babel = require(path.join(mods, "@babel/core"));
const src = fs.readFileSync(path.join(__dirname, "src/app.js"), "utf8");
const out = babel.transformSync(src, {
  babelrc: false, configFile: false, compact: false, comments: false,
  presets: [[path.join(mods, "@babel/preset-env"), { targets: "chrome 37, android 4.4", modules: false }]],
});
// Chrome < 45 (WebView de Android 5 sin actualizar) no tiene Object.assign
const POLYFILLS = `if (typeof Object.assign !== "function") {
  Object.assign = function (t) {
    for (var i = 1; i < arguments.length; i++) { var s = arguments[i];
      if (s) for (var k in s) if (Object.prototype.hasOwnProperty.call(s, k)) t[k] = s[k]; }
    return t;
  };
}
`;
const runtime = fs.readFileSync(path.join(mods, "regenerator-runtime/runtime.js"), "utf8");
fs.writeFileSync(path.join(__dirname, "app.js"),
  "/* GENERADO por build.js desde src/app.js — no editar a mano */\n" + POLYFILLS + runtime + "\n" + out.code);
console.log("app.js generado");
