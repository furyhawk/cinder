import type { EnemyRenderId } from '../sim/contracts';
import type { EnemyState } from '../sim/state';
import { NEON, withAlpha } from './theme';

export type EnemySilhouetteDraw = (
  context: CanvasRenderingContext2D,
  enemy: EnemyState,
  tick: number,
  toPlayerAngle: number,
) => void;

export const ENEMY_SILHOUETTES: Record<EnemyRenderId, EnemySilhouetteDraw> = {
  drone: (context, enemy, _tick, toPlayerAngle) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(toPlayerAngle);
    context.beginPath();
    context.moveTo(enemy.radius * 1.05, 0);
    context.lineTo(-enemy.radius * 0.72, -enemy.radius * 0.86);
    context.lineTo(-enemy.radius * 0.32, 0);
    context.lineTo(-enemy.radius * 0.72, enemy.radius * 0.86);
    context.closePath();
    context.fill();
    context.stroke();
    context.fillStyle = withAlpha(NEON.void, 0.72);
    context.beginPath();
    context.arc(enemy.radius * 0.18, 0, enemy.radius * 0.22, 0, Math.PI * 2);
    context.fill();
    context.restore();
  },
  runner: (context, enemy, _tick, toPlayerAngle) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(toPlayerAngle);
    context.beginPath();
    context.moveTo(enemy.radius * 1.25, 0);
    context.lineTo(-enemy.radius * 0.75, -enemy.radius * 0.62);
    context.lineTo(-enemy.radius * 0.25, 0);
    context.lineTo(-enemy.radius * 0.75, enemy.radius * 0.62);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  },
  orbiter: (context, enemy, tick) => {
    context.beginPath();
    context.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.strokeStyle = withAlpha(NEON.cyanBright, 0.72);
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(enemy.x, enemy.y, enemy.radius * 0.58, 0, Math.PI * 2);
    context.stroke();
    const orbitAngle = tick * 0.05 + enemy.seed * 1.73;
    context.fillStyle = NEON.white;
    context.beginPath();
    context.arc(
      enemy.x + Math.cos(orbitAngle) * enemy.radius * 0.78,
      enemy.y + Math.sin(orbitAngle) * enemy.radius * 0.78,
      2.2,
      0,
      Math.PI * 2,
    );
    context.fill();
  },
  charger: (context, enemy, _tick, toPlayerAngle) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(toPlayerAngle);
    context.beginPath();
    context.moveTo(enemy.radius * 1.2, 0);
    context.lineTo(-enemy.radius * 0.2, -enemy.radius * 0.95);
    context.lineTo(-enemy.radius * 0.65, -enemy.radius * 0.34);
    context.lineTo(-enemy.radius * 0.42, 0);
    context.lineTo(-enemy.radius * 0.65, enemy.radius * 0.34);
    context.lineTo(-enemy.radius * 0.2, enemy.radius * 0.95);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  },
  turret: (context, enemy, _tick, toPlayerAngle) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(toPlayerAngle);
    context.fillRect(
      -enemy.radius * 0.85,
      -enemy.radius * 0.85,
      enemy.radius * 1.7,
      enemy.radius * 1.7,
    );
    context.strokeRect(
      -enemy.radius * 0.85,
      -enemy.radius * 0.85,
      enemy.radius * 1.7,
      enemy.radius * 1.7,
    );
    context.fillStyle = NEON.amberBright;
    context.fillRect(0, -enemy.radius * 0.25, enemy.radius * 1.35, enemy.radius * 0.5);
    context.beginPath();
    context.arc(0, 0, enemy.radius * 0.34, 0, Math.PI * 2);
    context.fill();
    context.restore();
  },
  spinner: (context, enemy, tick) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(tick * 0.045 + enemy.seed * 0.2);
    for (let petal = 0; petal < 4; petal += 1) {
      context.beginPath();
      context.moveTo(0, 0);
      context.lineTo(enemy.radius * 0.36, -enemy.radius * 0.32);
      context.lineTo(enemy.radius * 1.12, 0);
      context.lineTo(enemy.radius * 0.36, enemy.radius * 0.32);
      context.closePath();
      context.fill();
      context.stroke();
      context.rotate(Math.PI / 2);
    }
    context.fillStyle = NEON.amberBright;
    context.beginPath();
    context.arc(0, 0, enemy.radius * 0.28, 0, Math.PI * 2);
    context.fill();
    context.restore();
  },
  splitter: (context, enemy) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.beginPath();
    for (let vertex = 0; vertex < 6; vertex += 1) {
      const angle = -Math.PI / 2 + (Math.PI * 2 * vertex) / 6;
      const x = Math.cos(angle) * enemy.radius;
      const y = Math.sin(angle) * enemy.radius;
      if (vertex === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
    context.stroke();
    context.strokeStyle = NEON.amberBright;
    context.lineWidth = 1.5;
    context.beginPath();
    for (let split = 0; split < 3; split += 1) {
      const angle = -Math.PI / 2 + (Math.PI * 2 * split) / 3;
      context.moveTo(0, 0);
      context.lineTo(
        Math.cos(angle) * enemy.radius * 0.78,
        Math.sin(angle) * enemy.radius * 0.78,
      );
    }
    context.stroke();
    context.restore();
  },
  lancer: (context, enemy, _tick, toPlayerAngle) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(toPlayerAngle);
    context.beginPath();
    context.moveTo(enemy.radius * 1.5, 0);
    context.lineTo(0, -enemy.radius * 0.55);
    context.lineTo(-enemy.radius * 0.9, 0);
    context.lineTo(0, enemy.radius * 0.55);
    context.closePath();
    context.fill();
    context.stroke();
    context.strokeStyle = withAlpha(NEON.white, 0.72);
    context.lineWidth = 1.5;
    context.beginPath();
    context.moveTo(enemy.radius * 1.28, 0);
    context.lineTo(enemy.radius * 0.34, 0);
    context.stroke();
    context.restore();
  },
  bomber: (context, enemy) => {
    context.beginPath();
    context.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.strokeStyle = NEON.amberBright;
    context.beginPath();
    context.arc(enemy.x, enemy.y, enemy.radius * 0.58, 0, Math.PI * 2);
    context.stroke();
  },
  sentinel: (context, enemy) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.beginPath();
    for (let vertex = 0; vertex < 3; vertex += 1) {
      const angle = -Math.PI / 2 + (Math.PI * 2 * vertex) / 3;
      const x = Math.cos(angle) * enemy.radius;
      const y = Math.sin(angle) * enemy.radius;
      if (vertex === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  },
  mortar: (context, enemy) => {
    context.beginPath();
    context.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.strokeStyle = NEON.amberBright;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(enemy.x - enemy.radius * 0.62, enemy.y);
    context.lineTo(enemy.x + enemy.radius * 0.62, enemy.y);
    context.moveTo(enemy.x, enemy.y - enemy.radius * 0.62);
    context.lineTo(enemy.x, enemy.y + enemy.radius * 0.62);
    context.stroke();
  },
  juggernaut: (context, enemy) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.fillRect(-enemy.radius * 0.78, -enemy.radius * 0.78, enemy.radius * 1.56, enemy.radius * 1.56);
    context.strokeRect(-enemy.radius * 0.78, -enemy.radius * 0.78, enemy.radius * 1.56, enemy.radius * 1.56);
    context.strokeStyle = NEON.amberBright;
    context.lineWidth = 3;
    context.strokeRect(-enemy.radius * 0.38, -enemy.radius * 0.38, enemy.radius * 0.76, enemy.radius * 0.76);
    context.restore();
  },
  brute: (context, enemy) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.beginPath();
    for (let vertex = 0; vertex < 6; vertex += 1) {
      const angle = (Math.PI * 2 * vertex) / 6;
      const x = Math.cos(angle) * enemy.radius;
      const y = Math.sin(angle) * enemy.radius;
      if (vertex === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.closePath();
    context.fill();
    context.stroke();
    context.strokeStyle = NEON.amberBright;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(0, 0, enemy.radius * 0.48, 0, Math.PI * 2);
    context.stroke();
    context.restore();
  },
  archer: (context, enemy) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(Math.PI / 4);
    context.fillRect(-enemy.radius * 0.72, -enemy.radius * 0.72, enemy.radius * 1.44, enemy.radius * 1.44);
    context.strokeRect(-enemy.radius * 0.72, -enemy.radius * 0.72, enemy.radius * 1.44, enemy.radius * 1.44);
    context.restore();
  },
  shade: (context, enemy) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.beginPath();
    context.moveTo(0, -enemy.radius);
    context.lineTo(enemy.radius, enemy.radius * 0.8);
    context.lineTo(-enemy.radius, enemy.radius * 0.8);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  },
  prism: (context, enemy, tick) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(tick * 0.015);
    for (let spoke = 0; spoke < 4; spoke += 1) {
      context.rotate(Math.PI / 2);
      context.fillRect(-enemy.radius * 0.16, -enemy.radius, enemy.radius * 0.32, enemy.radius * 0.72);
    }
    context.beginPath();
    context.arc(0, 0, enemy.radius * 0.38, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.restore();
  },
  marauder: (context, enemy) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.beginPath();
    context.moveTo(0, -enemy.radius);
    context.lineTo(enemy.radius, enemy.radius * 0.68);
    context.lineTo(0, enemy.radius * 0.3);
    context.lineTo(-enemy.radius, enemy.radius * 0.68);
    context.closePath();
    context.fill();
    context.stroke();
    context.restore();
  },
  voidling: (context, enemy) => {
    context.beginPath();
    context.arc(enemy.x, enemy.y, enemy.radius, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.strokeStyle = NEON.cyanBright;
    context.lineWidth = 2;
    context.beginPath();
    context.arc(enemy.x, enemy.y, enemy.radius * 0.55, 0, Math.PI * 2);
    context.stroke();
  },
  weaver: (context, enemy) => {
    context.save();
    context.translate(enemy.x, enemy.y);
    context.rotate(Math.PI / 4);
    context.fillRect(-enemy.radius * 0.7, -enemy.radius * 0.7, enemy.radius * 1.4, enemy.radius * 1.4);
    context.strokeRect(-enemy.radius * 0.7, -enemy.radius * 0.7, enemy.radius * 1.4, enemy.radius * 1.4);
    context.restore()
  },
};
