"use client";

import { useEffect, useRef, useState } from "react";

// Deterministic blob positions matching the original MercuryLogin ranges
// (avoids Math.random() prerender issues in Next.js 16 Cache Components).
const BLOBS_DATA = [
  { size: 280, left: 12, top: 14, animationDelay: -3, animationDuration: 19 },
  { size: 210, left: 72, top: 18, animationDelay: -11, animationDuration: 24 },
  { size: 320, left: 58, top: 62, animationDelay: -6, animationDuration: 28 },
  { size: 190, left: 20, top: 68, animationDelay: -15, animationDuration: 21 },
  { size: 240, left: 42, top: 34, animationDelay: -9, animationDuration: 26 },
  { size: 175, left: 82, top: 76, animationDelay: -17, animationDuration: 18 },
];

export function NeuralAccessLogin({
  email,
  password,
  onEmailChange,
  onPasswordChange,
  onSubmit,
  error,
  submitting = false,
}) {
  const [showPassword, setShowPassword] = useState(false);
  const blobRefs = useRef([]);

  useEffect(() => {
    const handleMouseMove = (e) => {
      const x = e.clientX / window.innerWidth;
      const y = e.clientY / window.innerHeight;

      blobRefs.current.forEach((blob, index) => {
        if (blob) {
          const speed = (index + 1) * 20;
          blob.style.marginLeft = `${x * speed}px`;
          blob.style.marginTop = `${y * speed}px`;
        }
      });
    };

    document.addEventListener("mousemove", handleMouseMove);
    return () => document.removeEventListener("mousemove", handleMouseMove);
  }, []);

  return (
    <div className="mercury-wrapper">
      <style>{`
        .mercury-wrapper {
          --m-bg: #050505;
          --m-mercury: #e0e0e0;
          --m-mercury-dark: #666666;
          --m-accent: #ffffff;
          --m-text-dim: rgba(255, 255, 255, 0.5);
          --m-filter-goo: url('#askdb-gooey');

          background-color: var(--m-bg);
          color: var(--m-accent);
          font-family: var(--font-geist-sans), ui-sans-serif, system-ui, sans-serif;
          min-height: 100vh;
          width: 100%;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
          position: relative;
        }

        .mercury-wrapper * {
          box-sizing: border-box;
          -webkit-font-smoothing: antialiased;
        }

        .mercury-stage {
          position: absolute;
          inset: 0;
          z-index: 0;
          filter: var(--m-filter-goo);
          opacity: 0.6;
          pointer-events: none;
        }

        .mercury-blob {
          position: absolute;
          background: linear-gradient(135deg, var(--m-mercury), #888888);
          border-radius: 50%;
          filter: blur(20px);
          animation: mercury-float 20s infinite alternate ease-in-out;
          box-shadow:
            inset -10px -10px 20px rgba(0, 0, 0, 0.5),
            10px 10px 30px rgba(255, 255, 255, 0.2);
          transition: margin 0.1s ease-out;
        }

        @keyframes mercury-float {
          0% { transform: translate(0, 0) scale(1); }
          33% { transform: translate(10vw, 20vh) scale(1.2); }
          66% { transform: translate(-5vw, 10vh) scale(0.8); }
          100% { transform: translate(5vw, -10vh) scale(1.1); }
        }

        @media (prefers-reduced-motion: reduce) {
          .mercury-blob {
            animation: none;
          }
        }

        .mercury-auth-container {
          position: relative;
          z-index: 10;
          width: 100%;
          max-width: 440px;
          padding: 40px;
        }

        .mercury-header {
          margin-bottom: 52px;
          text-align: left;
        }

        .mercury-brand-id {
          font-family: var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace;
          font-size: 10px;
          letter-spacing: 4px;
          text-transform: uppercase;
          color: var(--m-text-dim);
          margin-bottom: 10px;
          display: block;
        }

        .mercury-header h1 {
          font-weight: 800;
          font-size: 3rem;
          line-height: 0.92;
          letter-spacing: -2px;
          margin: 0 0 0 -2px;
          color: var(--m-accent);
        }

        .mercury-form-group {
          position: relative;
          margin-bottom: 30px;
          transition: transform 0.4s cubic-bezier(0.2, 1, 0.3, 1);
        }

        .mercury-form-group:focus-within {
          transform: translateX(10px);
        }

        .mercury-label-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 10px;
        }

        .mercury-form-group label {
          display: block;
          font-family: var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace;
          font-size: 11px;
          color: var(--m-text-dim);
          text-transform: uppercase;
          letter-spacing: 1.5px;
        }

        .mercury-toggle {
          background: transparent;
          border: none;
          font-family: var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace;
          font-size: 10px;
          letter-spacing: 1px;
          text-transform: uppercase;
          color: var(--m-text-dim);
          cursor: pointer;
          padding: 0;
          transition: color 0.25s;
        }

        .mercury-toggle:hover {
          color: var(--m-accent);
        }

        .mercury-form-group input {
          width: 100%;
          background: transparent;
          border: none;
          border-bottom: 1px solid rgba(255, 255, 255, 0.14);
          color: var(--m-accent);
          padding: 12px 0;
          font-size: 17px;
          outline: none;
          transition: border-color 0.4s;
        }

        .mercury-form-group input::placeholder {
          color: rgba(255, 255, 255, 0.25);
        }

        .mercury-input-glow {
          position: absolute;
          bottom: 0;
          left: 0;
          width: 0%;
          height: 2px;
          background: var(--m-mercury);
          transition: width 0.6s cubic-bezier(0.2, 1, 0.3, 1);
          box-shadow: 0 0 15px var(--m-mercury);
        }

        .mercury-form-group input:focus + .mercury-input-glow {
          width: 100%;
        }

        .mercury-error {
          margin-top: 12px;
          margin-bottom: -12px;
          font-family: var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace;
          font-size: 11px;
          color: #fca5a5;
          letter-spacing: 0.4px;
        }

        .mercury-submit-wrap {
          margin-top: 46px;
          position: relative;
          filter: var(--m-filter-goo);
        }

        .mercury-btn-base {
          background: var(--m-accent);
          color: #050505;
          border: none;
          padding: 18px 36px;
          font-size: 13px;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 2px;
          cursor: pointer;
          width: 100%;
          position: relative;
          z-index: 2;
          transition: letter-spacing 0.3s, opacity 0.25s;
        }

        .mercury-btn-base:hover:not(:disabled) {
          letter-spacing: 4px;
        }

        .mercury-btn-base:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .mercury-drop {
          position: absolute;
          top: 50%;
          left: 50%;
          width: 100%;
          height: 100%;
          background: var(--m-mercury);
          transform: translate(-50%, -50%);
          z-index: 1;
          border-radius: 50px;
          transition: all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275);
        }

        .mercury-submit-wrap:hover .mercury-drop {
          transform: translate(-50%, -50%) scale(1.05, 1.2);
          filter: brightness(1.2);
        }

        .mercury-footer-nav {
          margin-top: 40px;
          display: flex;
          justify-content: space-between;
          gap: 16px;
          font-family: var(--font-geist-mono), ui-monospace, SFMono-Regular, monospace;
          font-size: 10px;
          letter-spacing: 1px;
          color: var(--m-text-dim);
        }

        .mercury-svg-hidden {
          position: absolute;
          width: 0;
          height: 0;
        }
      `}</style>

      <svg className="mercury-svg-hidden" aria-hidden="true">
        <defs>
          <filter id="askdb-gooey">
            <feGaussianBlur in="SourceGraphic" stdDeviation="12" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 19 -9"
              result="goo"
            />
            <feComposite in="SourceGraphic" in2="goo" operator="atop" />
          </filter>
        </defs>
      </svg>

      <div className="mercury-stage">
        {BLOBS_DATA.map((data, index) => (
          <div
            key={index}
            ref={(el) => {
              blobRefs.current[index] = el;
            }}
            className="mercury-blob"
            style={{
              width: `${data.size}px`,
              height: `${data.size}px`,
              left: `${data.left}%`,
              top: `${data.top}%`,
              animationDelay: `${data.animationDelay}s`,
              animationDuration: `${data.animationDuration}s`,
            }}
          />
        ))}
      </div>

      <main className="mercury-auth-container">
        <header className="mercury-header">
          <span className="mercury-brand-id">AskDB · Certified SQL</span>
          <h1>
            NEURAL
            <br />
            ACCESS
          </h1>
        </header>

        <form autoComplete="off" onSubmit={onSubmit}>
          <div className="mercury-form-group">
            <div className="mercury-label-row">
              <label htmlFor="mercury-email">User Identity</label>
            </div>
            <input
              id="mercury-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => onEmailChange(e.target.value)}
              placeholder="name@company.com"
            />
            <div className="mercury-input-glow" />
          </div>

          <div className="mercury-form-group">
            <div className="mercury-label-row">
              <label htmlFor="mercury-password">Sequence Key</label>
              <button
                type="button"
                className="mercury-toggle"
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
            <input
              id="mercury-password"
              type={showPassword ? "text" : "password"}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => onPasswordChange(e.target.value)}
              placeholder="••••••••"
            />
            <div className="mercury-input-glow" />
          </div>

          {error && <p className="mercury-error">ERROR: {error}</p>}

          <div className="mercury-submit-wrap">
            <div className="mercury-drop" />
            <button type="submit" disabled={submitting} className="mercury-btn-base">
              {submitting ? "Authenticating..." : "Initialize Stream"}
            </button>
          </div>
        </form>

        <footer className="mercury-footer-nav">
          <span>READ-ONLY POSTGRES</span>
          <span>ROLE-BASED ACCESS</span>
        </footer>
      </main>
    </div>
  );
}

export default NeuralAccessLogin;
