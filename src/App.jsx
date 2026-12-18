import React, { useCallback, useEffect, useState } from 'react';
import { useColorDetector } from './useColorDetector.js';
import { colorName, toHex, textColorFor } from './colorUtils.js';

const INITIAL = { r: 17, g: 17, b: 17, id: 0 };

function enterFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement) return;
  const req = el.requestFullscreen || el.webkitRequestFullscreen || el.msRequestFullscreen;
  req?.call(el)?.catch?.(() => {});
}

function ColorLayer({ color, animate, onDone }) {
  const name = colorName(color.r, color.g, color.b);
  const hex = toHex(color.r, color.g, color.b);
  const fg = textColorFor(color);
  return (
    <div
      className={`layer${animate ? ' reveal' : ''}`}
      style={{ background: `rgb(${color.r},${color.g},${color.b})`, color: fg }}
      onAnimationEnd={onDone}
    >
      {color.id !== 0 && (
        <>
          <div className="info-left">
            <div className="name">{name}</div>
            <div className="hex">{hex}</div>
          </div>
          <div className="info-right">
            <div>R:{color.r}</div>
            <div>G:{color.g}</div>
            <div>B:{color.b}</div>
          </div>
        </>
      )}
    </div>
  );
}

export default function App() {
  const [isFullscreen, setIsFullscreen] = useState(!!document.fullscreenElement);
  const [showDebug, setShowDebug] = useState(false);
  // Ask for camera permission immediately on load.
  const { videoRef, status, error, color, debug } = useColorDetector(true);

  // Stack of layers: [settled base, ...revealing layers on top]
  const [layers, setLayers] = useState([INITIAL]);

  useEffect(() => {
    if (color) setLayers((prev) => [...prev, color]);
  }, [color]);

  const handleDone = useCallback((id) => {
    // Once a layer has fully covered the screen, everything beneath it can go.
    setLayers((prev) => {
      const idx = prev.findIndex((l) => l.id === id);
      return idx > 0 ? prev.slice(idx) : prev;
    });
  }, []);

  // Fullscreen: browsers only allow it after a user gesture, so we try on load
  // and again on the first click / key press.
  useEffect(() => {
    enterFullscreen();
    const onChange = () => setIsFullscreen(!!document.fullscreenElement);
    const onKey = (e) => {
      if (e.key === 'd' || e.key === 'D') setShowDebug((s) => !s);
      else if (e.key === 'f' || e.key === 'F') enterFullscreen();
      else if (!document.fullscreenElement) enterFullscreen();
    };
    document.addEventListener('fullscreenchange', onChange);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const waiting = layers.length === 1 && layers[0].id === 0;

  return (
    <div className="app" onClick={enterFullscreen}>
      {layers.map((l, i) => (
        <ColorLayer key={l.id} color={l} animate={i > 0} onDone={() => handleDone(l.id)} />
      ))}

      {/* Camera feed: hidden unless debug mode (press D) is on */}
      <video ref={videoRef} className={`cam${showDebug ? ' visible' : ''}`} playsInline muted />

      {status === 'requesting' && <div className="center-msg">Requesting camera access…</div>}
      {(status === 'denied' || status === 'error') && (
        <div className="center-msg error">
          {error}
          <br />
          <small>Allow camera access in your browser’s address bar and reload.</small>
        </div>
      )}
      {status === 'ready' && waiting && (
        <div className="center-msg">
          Hold a colored object close to the camera
          <br />
          <small>about 15 cm / 6 in away, filling the view</small>
        </div>
      )}

      {!isFullscreen && <div className="fs-hint">Click anywhere for full screen</div>}

      {showDebug && debug && (
        <pre className="debug">
          {`close:    ${debug.isClose}
center:   ${(debug.centerShare * 100 || 0).toFixed(0)}%
coverage: ${(debug.frameCoverage * 100 || 0).toFixed(0)}%
edges:    ${(debug.edge || 0).toFixed(1)}
bright:   ${(debug.brightness || 0).toFixed(0)}`}
        </pre>
      )}
    </div>
  );
}
