'use strict';

// Canvas-native scenery keeps every biome sharp at any display density.
window.HarvestArt = (() => {
  const palettes = {
    farm: {
      sky: ['#59bada', '#d8f0d9'],
      hills: ['#8bbeb0', '#589c83', '#347661'],
      soil: '#745343',
      edge: '#2e6b49',
      turf: '#8bc74d',
      light: '#d7ed89',
    },
    grass: {
      sky: ['#72b8cc', '#ffdcc0'],
      hills: ['#9cbdad', '#6a9e88', '#3f7b6b'],
      soil: '#655449',
      edge: '#316751',
      turf: '#78c069',
      light: '#c8e5a0',
    },
    jungle: {
      sky: ['#376a74', '#b3d4bc'],
      hills: ['#639e95', '#377d73', '#1a554d'],
      soil: '#4d5343',
      edge: '#1b6152',
      turf: '#55b979',
      light: '#b2e6ad',
    },
    cave: {
      sky: ['#142c45', '#31546a'],
      hills: ['#385770', '#244b5c', '#193c48'],
      soil: '#394858',
      edge: '#246779',
      turf: '#79bcb4',
      light: '#bde7d5',
    },
    sky: {
      sky: ['#75b7e1', '#e6f1ee'],
      hills: ['#c7dce8', '#a5cbd4', '#8cbbc4'],
      soil: '#88a3b0',
      edge: '#a5c5cf',
      turf: '#f3faf1',
      light: '#ffffff',
    },
    volcano: {
      sky: ['#634051', '#edae7c'],
      hills: ['#a8766e', '#775361', '#483c50'],
      soil: '#444551',
      edge: '#626978',
      turf: '#999b9d',
      light: '#d2c9ad',
    },
  };
  function rect(c, x, y, w, h, color, radius = 0) {
    c.fillStyle = color;
    if (radius) {
      c.beginPath();
      c.roundRect(x, y, w, h, radius);
      c.fill();
    } else c.fillRect(x, y, w, h);
  }
  function ellipse(c, x, y, rx, ry, color, angle = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.ellipse(x, y, rx, ry, angle, 0, Math.PI * 2);
    c.fill();
  }
  function path(c, points, color) {
    c.fillStyle = color;
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fill();
  }
  function cloud(c, x, y, size) {
    c.save();
    c.translate(x, y);
    c.scale(size, size);
    c.fillStyle = '#ffffffbb';
    c.beginPath();
    c.moveTo(-70, 12);
    c.bezierCurveTo(-90, -14, -55, -31, -35, -19);
    c.bezierCurveTo(-29, -66, 37, -68, 48, -28);
    c.bezierCurveTo(88, -44, 122, -8, 102, 14);
    c.bezierCurveTo(56, 29, -25, 27, -70, 12);
    c.fill();
    c.fillStyle = '#c8e6e45c';
    c.beginPath();
    c.moveTo(-67, 13);
    c.quadraticCurveTo(10, 8, 99, 14);
    c.quadraticCurveTo(27, 33, -67, 13);
    c.fill();
    c.restore();
  }
  function hill(c, camera, factor, y, amp, color, width, height) {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-20, height);
    for (let x = -20; x <= width + 40; x += 20) {
      const z = x + camera * factor;
      c.lineTo(x, y + Math.sin(z * 0.003) * amp + Math.sin(z * 0.0065 + 2) * amp * 0.35);
    }
    c.lineTo(width + 40, height);
    c.closePath();
    c.fill();
  }
  function tree(c, x, y, s, color, t) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    rect(c, -5, -94, 10, 98, '#355c51');
    c.translate(Math.sin(t * 0.8 + x) * 2, 0);
    ellipse(c, -18, -104, 30, 35, color);
    ellipse(c, 20, -106, 32, 35, color);
    ellipse(c, 0, -137, 34, 36, color);
    ellipse(c, -8, -148, 19, 18, '#cbe7b01f');
    c.restore();
  }
  function barn(c, x, y, s) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    rect(c, -52, -72, 106, 75, '#b75852');
    path(
      c,
      [
        [-65, -71],
        [-38, -113],
        [1, -128],
        [38, -110],
        [67, -71],
      ],
      '#584654',
    );
    path(
      c,
      [
        [-65, -71],
        [-38, -113],
        [1, -128],
        [5, -121],
        [-31, -106],
        [-55, -69],
      ],
      '#f3d8b1',
    );
    for (let i = -44; i < 54; i += 13) rect(c, i, -70, 2, 72, '#d978671f');
    rect(c, -22, -50, 44, 53, '#773d43');
    c.strokeStyle = '#efdbb6';
    c.lineWidth = 3;
    c.strokeRect(-22, -50, 44, 53);
    c.beginPath();
    c.moveTo(-21, -49);
    c.lineTo(21, 2);
    c.moveTo(21, -49);
    c.lineTo(-21, 2);
    c.stroke();
    rect(c, -7, -85, 15, 13, '#e7d5a9');
    rect(c, 60, -88, 28, 92, '#9caeab');
    ellipse(c, 74, -88, 14, 9, '#dde4d6');
    for (let y = -70; y < 0; y += 19) rect(c, 60, y, 28, 2, '#54797066');
    c.restore();
  }
  function windmill(c, x, y, s, t) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    path(
      c,
      [
        [-19, 0],
        [-9, -101],
        [9, -101],
        [19, 0],
      ],
      '#dfddc4',
    );
    rect(c, -4, -30, 9, 30, '#68827a');
    c.translate(0, -100);
    c.rotate(t * 0.38);
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      rect(c, -2, -63, 4, 64, '#506d66');
      path(
        c,
        [
          [-1, -14],
          [14, -22],
          [14, -65],
          [-1, -65],
        ],
        '#f5efd4',
      );
      for (let y = -58; y < -15; y += 9) rect(c, 0, y, 14, 2, '#b3bda4');
    }
    ellipse(c, 0, 0, 6, 6, '#eac97b');
    c.restore();
  }
  function crystal(c, x, y, s, color) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    path(
      c,
      [
        [-13, 0],
        [-20, -55],
        [-3, -88],
        [14, -53],
        [13, 0],
      ],
      color,
    );
    path(
      c,
      [
        [-3, -88],
        [2, -53],
        [0, 0],
        [13, 0],
        [14, -53],
      ],
      '#e5fff83d',
    );
    path(
      c,
      [
        [-13, 0],
        [-35, -26],
        [-34, -53],
        [-17, -41],
        [2, 0],
      ],
      color,
    );
    c.restore();
  }
  function backdrop(c, biome, t, camera, width, height) {
    const p = palettes[biome] || palettes.farm;
    const sky = c.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, p.sky[0]);
    sky.addColorStop(1, p.sky[1]);
    rect(c, 0, 0, width, height, sky);
    if (!['cave', 'jungle', 'volcano'].includes(biome)) {
      ellipse(c, width - 165, 110, 34, 34, biome === 'grass' ? '#ffe9bc' : '#fff1b6');
      for (let i = -1; i < 5; i++) {
        const x = i * 390 - ((camera * 0.13 + t * 7) % 390);
        cloud(c, x, 85 + Math.sin(i * 8) * 50, 0.65 + (i % 3) * 0.2);
      }
    }
    hill(c, camera, 0.1, 310, 52, p.hills[0], width, height);
    hill(c, camera, 0.2, 378, 37, p.hills[1], width, height);
    if (biome === 'farm' || biome === 'grass') {
      const offset = -((camera * 0.22) % 1500);
      for (let x = offset - 1500; x < width + 300; x += 1500) {
        barn(c, x + 640, 365, 0.7);
        windmill(c, x + 340, 377, 0.75, t);
        for (let i = 0; i < 5; i++)
          tree(c, x + 900 + i * 60, 400, 0.5 + (i % 2) * 0.15, '#508d77', t);
      }
      hill(c, camera, 0.32, 440, 22, p.hills[2], width, height);
      c.save();
      c.strokeStyle = '#bde1a335';
      c.lineWidth = 3;
      for (let i = -2; i < 18; i++) {
        const x = i * 115 - ((camera * 0.35) % 115);
        c.beginPath();
        c.moveTo(x, 440);
        c.quadraticCurveTo(x + 30, 478, x + 115, 510);
        c.stroke();
      }
      c.restore();
      const offset2 = -((camera * 0.45) % 76);
      for (let x = offset2; x < width + 80; x += 76) {
        rect(c, x, 454, 5, 42, '#dce4bb88');
        rect(c, x, 466, 77, 4, '#dce4bb88');
        rect(c, x, 482, 77, 4, '#dce4bb88');
      }
    } else if (biome === 'jungle') {
      for (let x = -160 - ((camera * 0.25) % 180); x < width + 160; x += 180)
        tree(c, x, 480, 2.7, '#286b60', t);
      hill(c, camera, 0.35, 498, 28, p.hills[2], width, height);
      for (let x = -100 - ((camera * 0.14) % 210); x < width + 150; x += 210) {
        c.strokeStyle = '#477f67';
        c.lineWidth = 5;
        c.beginPath();
        c.moveTo(x, -10);
        c.quadraticCurveTo(x + 110, 210, x + 40, 268);
        c.stroke();
        ellipse(c, x + 38, 245, 10, 24, '#6aaa78', -0.4);
      }
    } else if (biome === 'cave') {
      hill(c, camera, 0.32, 455, 37, p.hills[2], width, height);
      for (let i = -1; i < 8; i++) {
        const x = i * 220 - ((camera * 0.25) % 220);
        path(
          c,
          [
            [x, 0],
            [x + 52, 140 + Math.sin(i) * 45],
            [x + 115, 0],
          ],
          '#173849',
        );
        crystal(c, x + 140, 490, 1.0 + (i % 3) * 0.35, i % 2 ? '#528e9b' : '#73ab9d');
      }
    } else if (biome === 'volcano') {
      for (let x = -500 - ((camera * 0.15) % 780); x < width + 400; x += 780) {
        path(
          c,
          [
            [x, 440],
            [x + 200, 182],
            [x + 260, 164],
            [x + 330, 202],
            [x + 560, 450],
          ],
          '#6f505c',
        );
        path(
          c,
          [
            [x + 200, 182],
            [x + 260, 164],
            [x + 330, 202],
            [x + 296, 213],
            [x + 269, 198],
            [x + 237, 210],
          ],
          '#f3c393',
        );
        path(
          c,
          [
            [x + 257, 195],
            [x + 277, 259],
            [x + 260, 294],
            [x + 290, 370],
            [x + 269, 305],
            [x + 288, 260],
          ],
          '#ec9470',
        );
      }
      hill(c, camera, 0.3, 478, 28, p.hills[2], width, height);
      rect(c, 0, 530, width, 70, '#bc644d');
      for (let x = -40; x < width + 80; x += 100)
        ellipse(c, x + Math.sin(t + x) * 12, 548 + Math.sin(x) * 12, 30, 2, '#f6bd71');
    } else {
      for (let i = -1; i < 5; i++) {
        const x = i * 370 - ((camera * 0.25) % 370);
        cloud(c, x, 410 + Math.sin(i * 2) * 45, 1.8);
      }
    }
    if (biome !== 'volcano') {
      const depth = c.createLinearGradient(0, 500, 0, 600);
      depth.addColorStop(0, '#164c5322');
      depth.addColorStop(1, '#122f40');
      rect(c, 0, 500, width, 100, depth);
    }
  }

  function terrain(c, p, biome, t, camera, width) {
    const colors = palettes[biome] || palettes.farm;
    c.save();
    if (p.type === 'tilt') {
      c.translate(p.x + p.w / 2, p.y + p.h / 2);
      c.rotate(p.tiltAngle || 0);
      rect(c, -p.w / 2, -p.h / 2, p.w, p.h, '#276b77', 4);
      rect(c, -p.w / 2, -p.h / 2, p.w, 4, '#a5e0d6');
      ellipse(c, 0, 0, 5, 5, '#eae4bb');
      c.restore();
      return;
    }
    if (p.type === 'moving' || p.type === 'crumble' || p.vx || p.vy) {
      const crumble = p.type === 'crumble';
      if (crumble && p.crumbleTimer !== null) c.translate(Math.sin(t * 65) * 2, 0);
      if (p.moveY) {
        c.save();
        c.strokeStyle = '#f1f3d14d';
        c.lineWidth = 2;
        c.setLineDash([4, 7]);
        c.beginPath();
        c.moveTo(p.x + p.w / 2, p.endY);
        c.lineTo(p.x + p.w / 2, p.startY + p.h);
        c.stroke();
        c.restore();
      }
      rect(c, p.x, p.y + 5, p.w, p.h, '#304347', 4);
      rect(c, p.x, p.y, p.w, p.h - 3, crumble ? '#c29261' : '#ce9463', 4);
      rect(c, p.x, p.y, p.w, 5, crumble ? '#f4d7a0' : '#ffe0a0', 2);
      rect(c, p.x + 4, p.y + p.h - 10, p.w - 8, 3, '#85583f');
      for (let x = p.x + 10; x < p.x + p.w; x += 28) {
        rect(c, x, p.y + 7, 2, p.h - 12, '#664b3e55');
        ellipse(c, x + 9, p.y + 9, 2, 2, '#f4e6ba');
      }
      if (crumble) {
        c.strokeStyle = '#755a4c';
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(p.x + 35, p.y + 4);
        c.lineTo(p.x + 42, p.y + 12);
        c.lineTo(p.x + 33, p.y + p.h);
        c.stroke();
        if (p.crumbleTimer !== null)
          rect(c, p.x, p.y, p.w * Math.max(0, p.crumbleTimer / p.crumbleDelay), 4, '#fff8d7');
      }
      c.restore();
      return;
    }
    c.beginPath();
    c.rect(p.x, p.y, p.w, p.h);
    c.clip();
    const left = Math.max(p.x, camera - 20),
      right = Math.min(p.x + p.w, camera + width + 20);
    const stone = p.type === 'stone';
    const soil = c.createLinearGradient(0, p.y, 0, p.y + Math.min(p.h, 150));
    soil.addColorStop(0, stone ? '#82968b' : colors.soil);
    soil.addColorStop(1, stone ? '#455b59' : '#2c3b3b');
    rect(c, p.x, p.y, p.w, p.h, soil);
    if (stone) {
      for (let y = p.y + 8, row = 0; y < p.y + p.h; y += 27, row++) {
        for (let x = p.x - (row % 2) * 28; x < right; x += 56) {
          if (x + 56 < left) continue;
          rect(c, x + 2, y + 2, 52, 23, row % 3 ? '#d6e6cc13' : '#172f3326', 3);
          rect(c, x + 4, y + 2, 48, 2, '#def1d629');
          rect(c, x + 53, y, 2, 27, '#183b394d');
        }
      }
    } else {
      for (let y = p.y + 30; y < p.y + p.h; y += 32) {
        for (let x = Math.floor(left / 48) * 48; x < right; x += 48) {
          const z = Math.sin(x * 13.2 + y * 7.7);
          ellipse(c, x + z * 9, y + z * 7, 3 + Math.abs(z) * 4, 2, '#d5ad772a', z);
        }
      }
      c.strokeStyle = '#202c2c40';
      c.lineWidth = 2;
      for (let x = Math.floor(left / 95) * 95; x < right; x += 95) {
        c.beginPath();
        c.moveTo(x, p.y + 18);
        c.lineTo(x + 9, p.y + 35);
        c.lineTo(x + 4, p.y + 49);
        c.stroke();
      }
    }
    c.restore();
    c.save();
    rect(c, p.x, p.y, p.w, Math.min(11, p.h), colors.edge, 3);
    rect(c, p.x, p.y, p.w, 5, colors.turf, 2);
    rect(c, p.x + 2, p.y, p.w - 4, 2, colors.light);
    if (p.h > 45 && !['sky', 'volcano'].includes(biome)) {
      const start = Math.max(p.x + 6, Math.floor(left / 23) * 23);
      for (let x = start; x < right - 6; x += 23) {
        const sway = Math.sin(t * 1.8 + x * 0.2) * 2;
        c.strokeStyle = x % 3 ? colors.turf : colors.light;
        c.lineWidth = 2;
        c.beginPath();
        c.moveTo(x, p.y + 2);
        c.quadraticCurveTo(x - 2, p.y - 3, x - 3 + sway, p.y - 7);
        c.moveTo(x, p.y + 2);
        c.quadraticCurveTo(x + 4, p.y - 2, x + 5 + sway, p.y - 4);
        c.stroke();
        if (!stone && Math.abs(Math.sin(x * 9)) > 0.96) {
          ellipse(c, x + 3, p.y - 8, 3, 2, '#fff1ca');
          ellipse(c, x + 3, p.y - 8, 1, 1, '#e5ad53');
        }
      }
    }
    c.restore();
  }

  function farmhouse(c, t) {
    ellipse(c, 15, -1, 145, 10, '#153e4930');
    rect(c, -122, -132, 245, 127, '#d5e5df', 4);
    rect(c, 63, -132, 60, 127, '#b5ccc4');
    for (let y = -120; y < -8; y += 13) rect(c, -122, y, 245, 2, '#708e871f');
    path(
      c,
      [
        [-146, -130],
        [-30, -228],
        [138, -133],
      ],
      '#663e42',
    );
    path(
      c,
      [
        [-135, -132],
        [-30, -218],
        [125, -132],
      ],
      '#b56456',
    );
    for (let i = 0; i < 6; i++) {
      const y = -202 + i * 13;
      const f = (y + 218) / 86;
      rect(c, -30 - f * 105, y, f * 258, 3, '#e2967438');
    }
    rect(c, 78, -196, 22, 49, '#ded8bf');
    rect(c, 74, -200, 30, 7, '#839087');
    for (let i = 0; i < 3; i++) {
      const phase = (t * 0.22 + i / 3) % 1;
      c.save();
      c.globalAlpha = (1 - phase) * 0.28;
      ellipse(c, 89 + phase * 27, -213 - phase * 51, 8 + phase * 9, 7 + phase * 7, '#ffffff');
      c.restore();
    }
    rect(c, -139, -135, 273, 7, '#f5edce', 2);
    for (const x of [-92, 57]) {
      rect(c, x - 5, -105, 48, 48, '#3d696a', 3);
      rect(c, x, -101, 38, 39, '#8bbdc5', 2);
      path(
        c,
        [
          [x, -101],
          [x + 27, -101],
          [x, -74],
        ],
        '#e8f6e287',
      );
      rect(c, x + 17, -103, 3, 43, '#f7e7c5');
      rect(c, x - 1, -82, 40, 3, '#f7e7c5');
      rect(c, x - 6, -57, 50, 9, '#a6624d', 2);
      for (let i = 0; i < 4; i++) {
        ellipse(c, x + 4 + i * 10, -59, 6, 4, '#528867');
        ellipse(c, x + 4 + i * 10, -65, 3, 3, '#f0cb81');
      }
    }
    rect(c, -23, -88, 51, 83, '#365d59', 3);
    rect(c, -18, -81, 41, 77, '#24423f', 2);
    rect(c, -13, -76, 29, 34, '#133331', 2);
    rect(c, 14, -43, 4, 6, '#efc663', 1);
    rect(c, -120, -20, 244, 9, '#567972');
    rect(c, -120, -12, 244, 9, '#bdcbb2');
    rect(c, -55, -6, 127, 9, '#e0d8b7');
    for (let x = -115; x < 125; x += 45) {
      if (x > -30 && x < 35) continue;
      rect(c, x, -48, 5, 41, '#edf0d9');
    }
    rect(c, -119, -46, 85, 5, '#f5efd3');
    rect(c, 40, -46, 85, 5, '#f5efd3');
    rect(c, -122, -130, 6, 121, '#f5efd3');
    rect(c, 118, -130, 6, 121, '#f5efd3');
    ellipse(c, -85, -16, 14, 11, '#c78360');
    for (let i = 0; i < 4; i++) ellipse(c, -93 + i * 6, -31, 4, 13, '#588767', (i - 2) * 0.3);
  }
  function basket(c, x, y, s = 1, empty = false) {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.strokeStyle = empty ? '#687d72' : '#ffe298';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(0, -3, 12, Math.PI, 0);
    c.stroke();
    path(
      c,
      [
        [-17, -3],
        [17, -3],
        [13, 17],
        [-13, 17],
      ],
      empty ? '#365447' : '#c49048',
    );
    rect(c, -17, -4, 34, 5, empty ? '#577563' : '#ffe098', 2);
    for (let i = -9; i <= 9; i += 9) rect(c, i, 1, 2, 15, empty ? '#78928355' : '#ffe3a066');
    rect(c, -14, 7, 28, 2, empty ? '#78928355' : '#f5cb765f');
    if (!empty) {
      ellipse(c, -6, -5, 6, 6, '#efb945');
      ellipse(c, 6, -5, 6, 6, '#ffdc67');
      ellipse(c, 2, -12, 4, 2, '#70b47a', -0.4);
      ellipse(c, -8, -7, 2, 2, '#fff2b9');
    }
    c.restore();
  }
  function checkpoint(c, p, t) {
    c.save();
    c.translate(p.x + 20, p.groundY);
    rect(c, -3, -80, 6, 80, '#536961');
    ellipse(c, 0, -81, 5, 5, '#f3db99');
    path(
      c,
      [
        [3, -76],
        [46, -73 + Math.sin(t * 3) * 3],
        [34, -58],
        [46, -43],
        [3, -45],
      ],
      '#8ddbac',
    );
    c.strokeStyle = '#255844';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(12, -62);
    c.lineTo(19, -55);
    c.lineTo(31, -67);
    c.stroke();
    c.restore();
  }
  function basketHud(c, baskets, width) {
    c.save();
    rect(c, width - 170, 16, 154, 54, '#163b3de8', 8);
    c.fillStyle = '#d3e9d5';
    c.font = '700 10px Outfit';
    c.textAlign = 'center';
    c.fillText('GOLDEN HARVEST', width - 93, 30);
    for (let i = 0; i < 3; i++) basket(c, width - 136 + i * 43, 48, 0.62, !baskets[i]?.collected);
    c.restore();
  }
  function gate(c, p) {
    c.save();
    rect(c, p.x, p.y, p.w, p.h, '#345551');
    rect(c, p.x + 5, p.y, p.w - 10, p.h, '#b18358');
    for (let y = p.y; y < p.y + p.h; y += 36) {
      rect(c, p.x + 5, y, p.w - 10, 3, '#e2bf82');
      rect(c, p.x, y + 24, p.w, 6, '#42665e');
      ellipse(c, p.x + 5, y + 27, 2, 2, '#ccd7b8');
      ellipse(c, p.x + p.w - 5, y + 27, 2, 2, '#ccd7b8');
    }
    const y = p.y + p.h * 0.55;
    ellipse(c, p.x + p.w / 2, y, 22, 22, '#33594f');
    c.strokeStyle = '#ffe099';
    c.lineWidth = 3;
    c.beginPath();
    c.arc(p.x + p.w / 2, y - 4, 8, Math.PI, 0);
    c.stroke();
    rect(c, p.x + p.w / 2 - 11, y - 3, 22, 16, '#ffe099', 3);
    rect(c, p.x + p.w / 2 - 2, y + 2, 4, 7, '#6f6749', 1);
    c.restore();
  }
  return { backdrop, terrain, farmhouse, basket, checkpoint, basketHud, gate };
})();
