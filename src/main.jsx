
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";
import "./style.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Kusajili Service Worker kwa ajili ya PWA
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => {
        console.log("EAGT NYAKIGONGO PWA imeunganishwa.");
      })
      .catch((error) => {
        console.error("Service Worker registration failed:", error);
      });
  });
}
