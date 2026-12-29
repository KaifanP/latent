import { createRoot } from "react-dom/client";
import { FloatingBall } from "./FloatingBall";
import styles from "./styles.css?inline";

function initLatentExtension() {
  const HOST_ID = "latent-extension-host";

  // Prevent multiple injections
  if (document.getElementById(HOST_ID)) {
    return;
  }

  // Create isolated host element on the page
  const host = document.createElement("div");
  host.id = HOST_ID;

  // Reset host styles so host page CSS cannot override positioning
  host.style.position = "fixed";
  host.style.top = "0";
  host.style.left = "0";
  host.style.width = "0";
  host.style.height = "0";
  host.style.zIndex = "2147483647";
  host.style.pointerEvents = "none";

  // Ensure host is attached to DOM
  const targetParent = document.body || document.documentElement;
  targetParent.appendChild(host);

  // Attach Shadow DOM for complete CSS encapsulation
  const shadowRoot = host.attachShadow({ mode: "open" });

  // Inject extension styles inside Shadow DOM
  const styleEl = document.createElement("style");
  styleEl.textContent = styles;
  shadowRoot.appendChild(styleEl);

  // Mount React container inside Shadow DOM
  const container = document.createElement("div");
  container.id = "latent-extension-app";
  shadowRoot.appendChild(container);

  // Render floating ball UI
  const root = createRoot(container);
  root.render(<FloatingBall />);
}

// Ensure DOM is ready before initializing
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initLatentExtension);
} else {
  initLatentExtension();
}
