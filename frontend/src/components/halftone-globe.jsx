import { useEffect, useRef } from 'react';
import { useTheme } from '@/components/theme-provider';

function isLandSample(lat, lon) {
  const waveA =
    Math.sin(lon * 2.1 + 0.4) * Math.cos(lat * 1.9 - 0.3) +
    0.55 * Math.sin(lon * 4.3 - 1.1) * Math.sin(lat * 3.1 + 0.7);
  const waveB =
    0.45 * Math.cos(lon * 6.2 + lat * 2.7) +
    0.25 * Math.sin(lon * 9.5 - lat * 4.2);
  const polarCap = Math.abs(lat) > 1.24 ? 0.35 : 0;
  return waveA + waveB + polarCap > 0.14;
}

function buildSpherePoints(total = 2100) {
  const points = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < total; i++) {
    const y = 1 - (i / (total - 1)) * 2;
    const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const x = Math.cos(theta) * radiusAtY;
    const z = Math.sin(theta) * radiusAtY;
    const lat = Math.asin(y);
    const lon = Math.atan2(z, x);
    const land = isLandSample(lat, lon);

    if (land || i % 9 === 0) {
      points.push({ x, y, z, land });
    }
  }
  return points;
}

const SPHERE_POINTS = buildSpherePoints();

const HOTSPOTS = [
  { lat: 0.56, lon: -1.25, label: 'LIVE · INDEX' },
  { lat: 0.72, lon: 0.32, label: 'SYNTHESIS' },
  { lat: -0.34, lon: 0.92, label: 'VERIFIED · [1..N]' },
];

export function HalftoneGlobe({ active = false, compact = false, className = '' }) {
  const canvasRef = useRef(null);
  const dragRef = useRef({ dragging: false, lastX: 0, lastY: 0, rotY: 0.72, rotX: 0.22 });
  const activeRef = useRef(active);
  const { theme } = useTheme();

  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let animationId = 0;

    const getInkRgb = () => {
      const isDark =
        theme === 'dark' ||
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
      return isDark ? '245, 245, 245' : '15, 15, 15';
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const render = () => {
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      ctx.clearRect(0, 0, width, height);

      if (!dragRef.current.dragging) {
        dragRef.current.rotY += activeRef.current ? 0.011 : 0.0026;
      }

      const cx = width / 2;
      const cy = height / 2;
      const radius = Math.min(width, height) * (compact ? 0.44 : 0.4);
      const inkRgb = getInkRgb();

      const cosY = Math.cos(dragRef.current.rotY);
      const sinY = Math.sin(dragRef.current.rotY);
      const cosX = Math.cos(dragRef.current.rotX);
      const sinX = Math.sin(dragRef.current.rotX);

      // Subtle atmospheric halo
      const glow = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, radius * 1.15);
      glow.addColorStop(0, `rgba(${inkRgb}, ${compact ? 0.07 : 0.06})`);
      glow.addColorStop(1, `rgba(${inkRgb}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 1.15, 0, Math.PI * 2);
      ctx.fill();

      const projected = [];
      for (let i = 0; i < SPHERE_POINTS.length; i++) {
        const pt = SPHERE_POINTS[i];
        const x1 = pt.x * cosY - pt.z * sinY;
        const z1 = pt.x * sinY + pt.z * cosY;
        const y2 = pt.y * cosX - z1 * sinX;
        const z2 = pt.y * sinX + z1 * cosX;

        if (z2 < -0.35 && !pt.land) continue;

        const depth = (z2 + 1) / 2;
        projected.push({
          sx: cx + x1 * radius,
          sy: cy - y2 * radius,
          z2,
          depth,
          land: pt.land,
        });
      }

      projected.sort((a, b) => a.z2 - b.z2);

      for (let i = 0; i < projected.length; i++) {
        const p = projected[i];
        if (p.z2 < -0.08) {
          ctx.fillStyle = `rgba(${inkRgb}, 0.09)`;
          ctx.fillRect(p.sx, p.sy, 1.3, 1.3);
          continue;
        }
        const alpha = p.land ? 0.24 + p.depth * 0.74 : 0.07 + p.depth * 0.16;
        const size = p.land ? 1.5 + p.depth * 1.9 : 1.1;
        ctx.fillStyle = `rgba(${inkRgb}, ${alpha.toFixed(3)})`;
        ctx.fillRect(p.sx - size * 0.5, p.sy - size * 0.5, size, size);
      }

      if (!compact) {
        for (let i = 0; i < HOTSPOTS.length; i++) {
          const spot = HOTSPOTS[i];
          const hx = Math.cos(spot.lat) * Math.cos(spot.lon);
          const hy = Math.sin(spot.lat);
          const hz = Math.cos(spot.lat) * Math.sin(spot.lon);

          const x1 = hx * cosY - hz * sinY;
          const z1 = hx * sinY + hz * cosY;
          const y2 = hy * cosX - z1 * sinX;
          const z2 = hy * sinX + z1 * cosX;

          if (z2 > 0.14) {
            const sx = cx + x1 * radius;
            const sy = cy - y2 * radius;
            ctx.strokeStyle = `rgba(${inkRgb}, 0.7)`;
            ctx.lineWidth = 1;
            ctx.strokeRect(sx - 6, sy - 6, 12, 12);
            ctx.fillStyle = `rgba(${inkRgb}, 0.95)`;
            ctx.fillRect(sx - 1.5, sy - 1.5, 3, 3);

            ctx.font = '500 10px "JetBrains Mono", monospace';
            ctx.fillStyle = `rgba(${inkRgb}, 0.82)`;
            ctx.fillText(spot.label, sx + 12, sy + 3);
          }
        }
      }

      animationId = window.requestAnimationFrame(render);
    };

    animationId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animationId);
      window.removeEventListener('resize', resize);
    };
  }, [theme, compact]);

  const handlePointerDown = (e) => {
    dragRef.current.dragging = true;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.rotY += dx * 0.008;
    dragRef.current.rotX = Math.max(-0.9, Math.min(0.9, dragRef.current.rotX + dy * 0.006));
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
  };

  const handlePointerUp = () => {
    dragRef.current.dragging = false;
  };

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerLeave={handlePointerUp}
      aria-label="Interactive 3D halftone knowledge globe"
      className={`block w-full h-full cursor-grab active:cursor-grabbing select-none ${className}`}
    />
  );
}
