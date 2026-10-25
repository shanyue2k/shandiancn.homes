/**
 * 闪电机场 (Shandian Airport) - 高能赛博雷电引擎 (Cinematic Lightning Engine)
 * 纯原生 Canvas + 高性能 60FPS 渲染，全拟真分形分支、双重爆闪震撼照亮与地面积光火花
 * 零第三方依赖，极度轻量秒开，支持点击/触摸召唤天雷与自适应分辨率
 */

(function () {
  'use strict';

  // 创建并注入 Canvas 容器
  const canvas = document.createElement('canvas');
  canvas.id = 'lightning-canvas';
  document.body.prepend(canvas);

  const ctx = canvas.getContext('2d');
  let width = (canvas.width = window.innerWidth);
  let height = (canvas.height = window.innerHeight);
  let dpr = Math.min(window.devicePixelRatio || 1, 2);

  // 闪电闪光与震颤状态
  let flashAlpha = 0;
  let flashFlickerTimer = 0;
  let flashOrigin = { x: width / 2, y: 0 };
  let activeBolts = [];
  let groundSparks = [];
  let ambientParticles = [];

  // 初始化微型等离子粒子
  const PARTICLE_COUNT = 38;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    ambientParticles.push({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.6,
      vy: (Math.random() - 0.5) * 0.8 - 0.2,
      radius: Math.random() * 1.6 + 0.6,
      alpha: Math.random() * 0.6 + 0.2,
      hue: Math.random() > 0.4 ? 185 : 270 // 霓虹青 / 赛博紫
    });
  }

  // 视口自适应
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.scale(dpr, dpr);
  }
  window.addEventListener('resize', resize);
  resize();

  // 分形雷电生成算法 (Recursive Fractal Branching)
  function createBoltSegments(x1, y1, x2, y2, displace, maxSegments = 6) {
    const points = [{ x: x1, y: y1 }, { x: x2, y: y2 }];
    let currentDisplace = displace;

    for (let i = 0; i < maxSegments; i++) {
      const newPoints = [];
      for (let j = 0; j < points.length - 1; j++) {
        const p1 = points[j];
        const p2 = points[j + 1];
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;

        // 计算法向量随机偏移
        const normalX = -(p2.y - p1.y);
        const normalY = p2.x - p1.x;
        const len = Math.sqrt(normalX * normalX + normalY * normalY) || 1;
        const offset = (Math.random() - 0.5) * currentDisplace * 2;

        const newX = midX + (normalX / len) * offset;
        const newY = midY + (normalY / len) * offset;

        newPoints.push(p1);
        newPoints.push({ x: newX, y: newY });
      }
      newPoints.push(points[points.length - 1]);
      points.length = 0;
      points.push(...newPoints);
      currentDisplace *= 0.52; // 逐渐收敛
    }

    return points;
  }

  // 构造单道闪电（包含主干与次级分支）
  function createLightningBolt(startX, startY, targetX, targetY, isMain = true, depth = 0) {
    const dx = targetX - startX;
    const dy = targetY - startY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const displace = Math.min(dist * 0.28, isMain ? 140 : 65);

    const segments = createBoltSegments(startX, startY, targetX, targetY, displace, isMain ? 5 : 4);
    const branches = [];

    // 主干生成分形副支
    if (depth < 2) {
      const branchCount = isMain ? Math.floor(Math.random() * 3) + 2 : (Math.random() > 0.4 ? 1 : 0);
      for (let b = 0; b < branchCount; b++) {
        const segIdx = Math.floor(Math.random() * (segments.length - 6)) + 3;
        const startPt = segments[segIdx];
        if (startPt) {
          const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 1.2;
          const branchLen = dist * (Math.random() * 0.35 + 0.2);
          const bTargetX = startPt.x + Math.cos(angle) * branchLen;
          const bTargetY = startPt.y + Math.sin(angle) * branchLen;

          branches.push(createLightningBolt(startPt.x, startPt.y, bTargetX, bTargetY, false, depth + 1));
        }
      }
    }

    // 落地火花
    if (isMain && targetY > height * 0.6) {
      createSparks(targetX, targetY);
    }

    return {
      segments,
      branches,
      isMain,
      maxLife: Math.floor(Math.random() * 8) + 12,
      life: 0,
      alpha: 1,
      width: isMain ? (Math.random() * 1.5 + 2.5) : (Math.random() * 1.0 + 1.0)
    };
  }

  // 产生接触点电弧溅射火花
  function createSparks(x, y) {
    const sparkCount = Math.floor(Math.random() * 12) + 8;
    for (let i = 0; i < sparkCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 6 + 2;
      groundSparks.push({
        x: x,
        y: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed * 0.6 - 1.5,
        life: 0,
        maxLife: Math.floor(Math.random() * 16) + 10,
        radius: Math.random() * 2 + 1,
        color: Math.random() > 0.3 ? '#00e5ff' : '#ffffff'
      });
    }
  }

  // 触发一次闪电打击与画面真实爆闪 (Flash & Illumination)
  function triggerStrike(customX, customY) {
    const startX = customX !== undefined ? (customX + (Math.random() - 0.5) * 150) : (Math.random() * width * 0.9 + width * 0.05);
    const startY = -10;
    const targetX = customX !== undefined ? customX : (startX + (Math.random() - 0.5) * 450);
    const targetY = customY !== undefined ? customY : (height * (Math.random() * 0.45 + 0.55));

    flashOrigin = { x: startX, y: startY };
    
    // 主闪电与可能出现的双生并行副雷
    activeBolts.push(createLightningBolt(startX, startY, targetX, targetY, true, 0));
    if (Math.random() > 0.4) {
      // 伴生雷
      activeBolts.push(createLightningBolt(startX + (Math.random() - 0.5) * 80, startY, targetX + (Math.random() - 0.5) * 90, targetY - Math.random() * 60, false, 0));
    }

    // 画面震撼爆闪控制：高烈度起手 + 拟真双频回闪 (Double Flash)
    flashAlpha = Math.random() * 0.45 + 0.5; // 真实环境不过曝但有强烈冲击感
    flashFlickerTimer = 3;

    // 同步给页面元素添加瞬时辉光冲击类名
    document.body.classList.add('thunder-striking');
    setTimeout(() => {
      document.body.classList.remove('thunder-striking');
    }, 180);
  }

  // 绘制单道闪电树
  function drawBolt(bolt) {
    const progress = bolt.life / bolt.maxLife;
    // 闪烁渐隐算法
    let flicker = Math.sin(bolt.life * 1.8) > 0 ? 1 : 0.65;
    if (progress > 0.6) flicker *= (1 - progress) / 0.4;
    const currentAlpha = bolt.alpha * flicker;

    if (currentAlpha <= 0.01) return;

    // 绘制主干或副干
    const segs = bolt.segments;
    if (segs.length > 1) {
      // 1. 外层等离子光晕 (Cyan & Violet Outer Glow)
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(segs[0].x, segs[0].y);
      for (let i = 1; i < segs.length; i++) {
        ctx.lineTo(segs[i].x, segs[i].y);
      }
      ctx.strokeStyle = bolt.isMain ? 'rgba(0, 229, 255, ' + (currentAlpha * 0.75) + ')' : 'rgba(139, 92, 246, ' + (currentAlpha * 0.55) + ')';
      ctx.lineWidth = bolt.width * 3.5;
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = bolt.isMain ? 28 : 14;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'miter';
      ctx.stroke();

      // 2. 核心白热纯电层 (Pure White Hot Core)
      ctx.beginPath();
      ctx.moveTo(segs[0].x, segs[0].y);
      for (let i = 1; i < segs.length; i++) {
        ctx.lineTo(segs[i].x, segs[i].y);
      }
      ctx.strokeStyle = 'rgba(255, 255, 255, ' + (currentAlpha * 0.95) + ')';
      ctx.lineWidth = Math.max(bolt.width * 0.75, 1.2);
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.restore();
    }

    // 递归绘制所有子分支
    for (let i = 0; i < bolt.branches.length; i++) {
      bolt.branches[i].alpha = currentAlpha * 0.85;
      drawBolt(bolt.branches[i]);
    }

    bolt.life++;
  }

  // 主渲染循环 60FPS
  let nextStrikeTime = Date.now() + 800; // 首次启动快速劈下第一道闪电

  function loop() {
    ctx.clearRect(0, 0, width, height);

    const now = Date.now();

    // 自动触发闪电：高频且充满张力 (每 1.2s ~ 2.6s 必有轰鸣闪电)
    if (now >= nextStrikeTime) {
      triggerStrike();
      // 下一次打击间隔 (高频打击：有时伴随 0.2s 内的连环雷)
      const isBurst = Math.random() > 0.7;
      nextStrikeTime = now + (isBurst ? (Math.random() * 350 + 150) : (Math.random() * 1600 + 1000));
    }

    // 1. 渲染全屏天空环境爆闪照亮 (Ambient Shockwave Illumination)
    if (flashAlpha > 0.01) {
      // 真实天空径向辉光：以闪电发源地为核心，震撼照亮整片黑夜
      const flashGrad = ctx.createRadialGradient(
        flashOrigin.x, flashOrigin.y, 40,
        flashOrigin.x, flashOrigin.y, Math.max(width, height) * 0.9
      );
      flashGrad.addColorStop(0, 'rgba(0, 229, 255, ' + (flashAlpha * 0.45) + ')');
      flashGrad.addColorStop(0.35, 'rgba(139, 92, 246, ' + (flashAlpha * 0.28) + ')');
      flashGrad.addColorStop(0.7, 'rgba(10, 15, 30, ' + (flashAlpha * 0.15) + ')');
      flashGrad.addColorStop(1, 'rgba(10, 13, 20, 0)');

      ctx.fillStyle = flashGrad;
      ctx.fillRect(0, 0, width, height);

      // 全屏微亮漫反射 (真实闪电瞬间黑夜如昼的视觉冲击)
      ctx.fillStyle = 'rgba(210, 245, 255, ' + (flashAlpha * 0.12) + ')';
      ctx.fillRect(0, 0, width, height);

      // 拟真双频回闪逻辑
      if (flashFlickerTimer > 0) {
        flashFlickerTimer--;
        if (flashFlickerTimer === 1) {
          flashAlpha = Math.min(flashAlpha + 0.25, 0.75); // 次级回光微闪
        }
      }
      flashAlpha *= 0.84; // 迅速衰减
    }

    // 2. 渲染微型等离子浮动粒子
    for (let p of ambientParticles) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0) p.x = width;
      if (p.x > width) p.x = 0;
      if (p.y < 0) p.y = height;
      if (p.y > height) p.y = 0;

      // 闪电爆发时粒子被瞬间激活发光
      const boost = flashAlpha > 0.1 ? 2.2 : 1.0;
      ctx.save();
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * boost, 0, Math.PI * 2);
      ctx.fillStyle = p.hue === 185 ? 
        `rgba(0, 229, 255, ${p.alpha * boost})` : 
        `rgba(168, 85, 247, ${p.alpha * boost})`;
      ctx.shadowColor = '#00e5ff';
      ctx.shadowBlur = 6 * boost;
      ctx.fill();
      ctx.restore();
    }

    // 3. 渲染活跃的闪电束
    for (let i = activeBolts.length - 1; i >= 0; i--) {
      const bolt = activeBolts[i];
      drawBolt(bolt);
      if (bolt.life >= bolt.maxLife) {
        activeBolts.splice(i, 1);
      }
    }

    // 4. 渲染地面接触火花微粒
    for (let i = groundSparks.length - 1; i >= 0; i--) {
      const s = groundSparks[i];
      s.x += s.vx;
      s.y += s.vy;
      s.vy += 0.25; // 重力微落
      s.life++;

      const pLife = 1 - (s.life / s.maxLife);
      if (pLife > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.radius * pLife, 0, Math.PI * 2);
        ctx.fillStyle = s.color;
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 8;
        ctx.fill();
        ctx.restore();
      }

      if (s.life >= s.maxLife) {
        groundSparks.splice(i, 1);
      }
    }

    requestAnimationFrame(loop);
  }

  // 启动渲染循环
  requestAnimationFrame(loop);

  // 交互彩蛋：点击屏幕任何地方，直接在该处召唤天降闪电！
  window.addEventListener('pointerdown', function (e) {
    // 排除点击按钮或超链接的情形
    if (e.target.closest('a') || e.target.closest('button') || e.target.closest('summary')) {
      return;
    }
    triggerStrike(e.clientX, e.clientY);
  });

})();
