/* Particles and skid marks: smoke when a car drifts, sparks when it scrapes
   the wall, and the dark arcs tyres leave on the asphalt. Visual only — the
   simulation never reads these back. */

export function makeParticles() {
  return {
    list: [],
    skids: [],
    spawnSmoke(x, y, angle) {
      if (this.list.length > 220) return;
      this.list.push({
        kind: 'smoke', x, y,
        vx: Math.cos(angle + Math.PI) * 30 + (Math.random() - 0.5) * 40,
        vy: Math.sin(angle + Math.PI) * 30 + (Math.random() - 0.5) * 40,
        life: 0.7, max: 0.7, size: 7 + Math.random() * 6,
      });
    },
    spawnSparks(x, y, angle) {
      for (let i = 0; i < 6; i++) {
        if (this.list.length > 220) return;
        const a = angle + (Math.random() - 0.5) * 2.2;
        const sp = 120 + Math.random() * 220;
        this.list.push({
          kind: 'spark', x, y,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 0.35, max: 0.35, size: 2 + Math.random() * 2,
        });
      }
    },
    addSkid(x, y, angle) {
      this.skids.push({ x, y, angle, life: 9 });
      if (this.skids.length > 400) this.skids.shift();
    },
    step(dt) {
      for (const p of this.list) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
      }
      this.list = this.list.filter((p) => p.life > 0);
      for (const s of this.skids) s.life -= dt;
      this.skids = this.skids.filter((s) => s.life > 0);
    },
    draw(ctx) {
      for (const s of this.skids) {
        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.angle);
        ctx.globalAlpha = Math.min(0.5, s.life / 9 * 0.5);
        ctx.fillStyle = '#1a1a1a';
        ctx.fillRect(-7, -3, 14, 6);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
      for (const p of this.list) {
        const f = p.life / p.max;
        if (p.kind === 'smoke') {
          ctx.globalAlpha = f * 0.35;
          ctx.fillStyle = '#e8e8e8';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1.6 - f * 0.6), 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.globalAlpha = f;
          ctx.fillStyle = '#ffd23d';
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    },
  };
}
