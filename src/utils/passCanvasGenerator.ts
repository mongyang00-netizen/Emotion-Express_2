import { UserPassData, ReflectionScene, CoreEmotionId } from '../types/story';
import { CORE_EMOTIONS, CORE_EMOTION_ORDER } from '../data/storyData';

/**
 * Standalone, pure SVG vector definitions for emojis and icons.
 * Avoids iOS Safari WebKit limitations where system emoji fonts fail to rasterize to Canvas 2D.
 */
const EMOJI_SVGS: Record<string, string> = {
  train: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
    <rect x="8" y="24" width="48" height="26" rx="6" fill="#fef3c7" stroke="#b45309" stroke-width="2.5"/>
    <path d="M8 36 h48 v14 H8 Z" fill="#f59e0b"/>
    <path d="M48 24 h8 c2 0 4 2 4 4 v18 c0 4 -3 8 -8 8 h-4 Z" fill="#ea580c"/>
    <rect x="42" y="12" width="8" height="12" rx="2" fill="#78350f"/>
    <ellipse cx="46" cy="12" rx="6" ry="2.5" fill="#f59e0b"/>
    <circle cx="34" cy="8" r="4" fill="#ffffff" opacity="0.9"/>
    <circle cx="26" cy="6" r="3" fill="#ffffff" opacity="0.7"/>
    <rect x="14" y="27" width="10" height="9" rx="2" fill="#38bdf8" stroke="#0369a1" stroke-width="1.5"/>
    <rect x="28" y="27" width="10" height="9" rx="2" fill="#38bdf8" stroke="#0369a1" stroke-width="1.5"/>
    <circle cx="58" cy="38" r="3.5" fill="#fef08a" stroke="#d97706" stroke-width="1.5"/>
    <circle cx="18" cy="50" r="7" fill="#334155" stroke="#0f172a" stroke-width="2"/>
    <circle cx="18" cy="50" r="3" fill="#94a3b8"/>
    <circle cx="34" cy="50" r="7" fill="#334155" stroke="#0f172a" stroke-width="2"/>
    <circle cx="34" cy="50" r="3" fill="#94a3b8"/>
    <circle cx="50" cy="50" r="7" fill="#334155" stroke="#0f172a" stroke-width="2"/>
    <circle cx="50" cy="50" r="3" fill="#94a3b8"/>
    <rect x="18" y="48" width="32" height="3.5" rx="1.5" fill="#e2e8f0" stroke="#475569" stroke-width="1"/>
  </svg>`,

  worried: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
    <circle cx="32" cy="32" r="28" fill="#fbbf24" stroke="#d97706" stroke-width="2.5"/>
    <path d="M16 20 Q 22 17 26 21" fill="none" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
    <path d="M48 20 Q 42 17 38 21" fill="none" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="22" cy="27" rx="3.5" ry="4.5" fill="#292524"/>
    <circle cx="21" cy="25.5" r="1.3" fill="#ffffff"/>
    <ellipse cx="42" cy="27" rx="3.5" ry="4.5" fill="#292524"/>
    <circle cx="41" cy="25.5" r="1.3" fill="#ffffff"/>
    <path d="M22 45 Q 32 37 42 45" fill="none" stroke="#78350f" stroke-width="3.5" stroke-linecap="round"/>
  </svg>`,

  upset: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
    <circle cx="32" cy="32" r="28" fill="#fbbf24" stroke="#d97706" stroke-width="2.5"/>
    <path d="M16 21 Q 22 18 27 22" fill="none" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
    <path d="M48 21 Q 42 18 37 22" fill="none" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
    <path d="M18 28 Q 22 32 26 28" fill="none" stroke="#292524" stroke-width="3" stroke-linecap="round"/>
    <path d="M38 28 Q 42 32 46 28" fill="none" stroke="#292524" stroke-width="3" stroke-linecap="round"/>
    <path d="M23 44 Q 32 37 41 44" fill="none" stroke="#78350f" stroke-width="3.5" stroke-linecap="round"/>
  </svg>`,

  surprised: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
    <circle cx="32" cy="32" r="28" fill="#fbbf24" stroke="#ca8a04" stroke-width="2.5"/>
    <path d="M17 17 Q 22 12 27 17" fill="none" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
    <path d="M37 17 Q 42 12 47 17" fill="none" stroke="#78350f" stroke-width="3" stroke-linecap="round"/>
    <ellipse cx="22" cy="27" rx="4" ry="5" fill="#292524"/>
    <circle cx="21" cy="25" r="1.4" fill="#ffffff"/>
    <ellipse cx="42" cy="27" rx="4" ry="5" fill="#292524"/>
    <circle cx="41" cy="25" r="1.4" fill="#ffffff"/>
    <ellipse cx="32" cy="44" rx="6" ry="7.5" fill="#78350f"/>
  </svg>`,

  excited: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
    <circle cx="32" cy="32" r="28" fill="#fbbf24" stroke="#c2410c" stroke-width="2.5"/>
    <polygon points="23,17 25,23 31,23 26,27 28,33 23,29 18,33 20,27 15,23 21,23" fill="#f59e0b" stroke="#78350f" stroke-width="1.2"/>
    <polygon points="23,19 24.5,23.5 28.5,23.5 25,26.5 26.5,31 23,28 19.5,31 21,26.5 17.5,23.5 21.5,23.5" fill="#fef08a"/>
    <polygon points="41,17 43,23 49,23 44,27 46,33 41,29 36,33 38,27 33,23 39,23" fill="#f59e0b" stroke="#78350f" stroke-width="1.2"/>
    <polygon points="41,19 42.5,23.5 46.5,23.5 43,26.5 44.5,31 41,28 37.5,31 39,26.5 35.5,23.5 39.5,23.5" fill="#fef08a"/>
    <path d="M20 38 Q 32 38 44 38 C 44 48, 38 52, 32 52 C 26 52, 20 48, 20 38 Z" fill="#78350f" stroke="#78350f" stroke-width="1"/>
    <path d="M21 38 Q 32 38 43 38 C 43 41, 40 43, 32 43 C 24 43, 21 41, 21 38 Z" fill="#ffffff"/>
    <path d="M26 48 C 28 45, 36 45, 38 48 C 36 51, 28 51, 26 48 Z" fill="#f43f5e"/>
  </svg>`,
};

function loadSvgElement(svgString: string): Promise<HTMLImageElement> {
  return new Promise((resolve) => {
    const img = new Image();
    const encoded = encodeURIComponent(svgString.trim());
    img.src = `data:image/svg+xml;charset=utf-8,${encoded}`;
    if (img.complete && img.naturalWidth > 0) {
      resolve(img);
      return;
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(img);
    setTimeout(() => resolve(img), 400);
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Break overly long single tokens if needed
      if (ctx.measureText(word).width > maxWidth) {
        let slice = '';
        for (const ch of word) {
          if (ctx.measureText(slice + ch).width <= maxWidth) {
            slice += ch;
          } else {
            if (slice) lines.push(slice);
            slice = ch;
          }
        }
        current = slice;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

/**
 * High-resolution Canvas 2D Boarding Pass Generator.
 * 100% offline, reflects actual 0-4 stamps, selected scene, and learner's written reflection sentence.
 */
export async function generatePassCanvas(
  passData: UserPassData,
  selectedScene: ReflectionScene,
  sceneImageElement?: HTMLImageElement | null
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore
    }
  }

  const [trainImg, worriedImg, upsetImg, surprisedImg, excitedImg] = await Promise.all([
    loadSvgElement(EMOJI_SVGS.train),
    loadSvgElement(EMOJI_SVGS.worried),
    loadSvgElement(EMOJI_SVGS.upset),
    loadSvgElement(EMOJI_SVGS.surprised),
    loadSvgElement(EMOJI_SVGS.excited),
  ]);

  const emotionSvgMap: Record<CoreEmotionId, HTMLImageElement> = {
    worried: worriedImg,
    upset: upsetImg,
    surprised: surprisedImg,
    excited: excitedImg,
  };

  const canvas = document.createElement('canvas');
  const SCALE = 2.5;
  const W = 900;
  const H = 940;
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;

  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not get canvas 2D context');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.scale(SCALE, SCALE);

  const roundRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    radius: number,
    fill = true,
    stroke = false
  ) => {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
    if (fill) ctx.fill();
    if (stroke) ctx.stroke();
  };

  // 1. Background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, W, H);

  // 2. Ticket Card Body
  const margin = 20;
  const cardW = W - margin * 2;
  const cardH = H - margin * 2;

  ctx.fillStyle = 'rgba(217, 119, 6, 0.10)';
  roundRect(margin + 4, margin + 6, cardW, cardH, 28, true, false);

  const bgGrad = ctx.createLinearGradient(margin, margin, margin + cardW, margin + cardH);
  bgGrad.addColorStop(0, '#fffdf5');
  bgGrad.addColorStop(0.5, '#ffffff');
  bgGrad.addColorStop(1, '#fff7ed');
  ctx.fillStyle = bgGrad;
  roundRect(margin, margin, cardW, cardH, 24, true, false);

  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 3;
  roundRect(margin, margin, cardW, cardH, 24, false, true);

  // 3. Top Header Section
  const headerH = 100;
  const headerGrad = ctx.createLinearGradient(margin, margin, margin + cardW, margin);
  headerGrad.addColorStop(0, '#d97706');
  headerGrad.addColorStop(0.5, '#ea580c');
  headerGrad.addColorStop(1, '#b45309');

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(margin + 24, margin);
  ctx.lineTo(margin + cardW - 24, margin);
  ctx.quadraticCurveTo(margin + cardW, margin, margin + cardW, margin + 24);
  ctx.lineTo(margin + cardW, margin + headerH);
  ctx.lineTo(margin, margin + headerH);
  ctx.lineTo(margin, margin + 24);
  ctx.quadraticCurveTo(margin, margin, margin + 24, margin);
  ctx.closePath();
  ctx.clip();

  ctx.fillStyle = headerGrad;
  ctx.fillRect(margin, margin, cardW, headerH);

  if (trainImg && trainImg.naturalWidth > 0) {
    ctx.drawImage(trainImg, margin + 24, margin + 26, 48, 48);
  }

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('OFFICIAL READING CERTIFICATE', margin + 85, margin + 42);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 24px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('EMOTION EXPRESS PASS', margin + 85, margin + 74);

  ctx.fillStyle = '#fef3c7';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'right';
  ctx.fillText('TICKET NO.', margin + cardW - 28, margin + 42);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 16px monospace';
  ctx.fillText(passData.ticketNumber, margin + cardW - 28, margin + 72);

  ctx.restore();
  ctx.textAlign = 'left';

  // 4. Story & Learner Details Row
  const detailsY = margin + headerH + 32;

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('STORY TITLE', margin + 28, detailsY);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('The Unread Message', margin + 28, detailsY + 28);

  ctx.fillStyle = '#b45309';
  ctx.font = 'bold 13px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('Interactive English Storybook', margin + 28, detailsY + 48);

  const rightX = margin + cardW - 28;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('LEARNER / EXPLORER', rightX, detailsY);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(passData.studentName, rightX, detailsY + 28);

  ctx.fillStyle = '#64748b';
  ctx.font = 'bold 13px monospace';
  ctx.fillText(passData.date, rightX, detailsY + 48);
  ctx.textAlign = 'left';

  // Dashed Divider 1
  const divider1Y = detailsY + 70;
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(margin + 20, divider1Y);
  ctx.lineTo(margin + cardW - 20, divider1Y);
  ctx.stroke();
  ctx.setLineDash([]);

  // 5. 4 Emotion Stamps Section (Reflects actual collected vs uncollected)
  const collectedCount = passData.stampsCollected.length;
  const stampsTitleY = divider1Y + 28;
  ctx.fillStyle = '#78350f';
  ctx.font = 'bold 15px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('★ 4대 감정 스탬프', margin + 28, stampsTitleY);

  // Status badge
  ctx.fillStyle = collectedCount === 4 ? '#d1fae5' : '#fef3c7';
  roundRect(margin + cardW - 165, stampsTitleY - 17, 137, 26, 13, true, false);
  ctx.fillStyle = collectedCount === 4 ? '#065f46' : '#92400e';
  ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(
    collectedCount === 4 ? '✔ All 4 Unlocked!' : `★ ${collectedCount} / 4 Collected`,
    margin + cardW - 165 + 68.5,
    stampsTitleY
  );
  ctx.textAlign = 'left';

  const stampGap = 12;
  const totalStampWidth = cardW - 56;
  const stampWidth = (totalStampWidth - stampGap * 3) / 4;
  const stampH = 124;
  const stampsBoxY = stampsTitleY + 14;

  CORE_EMOTION_ORDER.forEach((key, idx) => {
    const sX = margin + 28 + idx * (stampWidth + stampGap);
    const sY = stampsBoxY;
    const info = CORE_EMOTIONS[key];
    const isCollected = passData.stampsCollected.includes(key);

    if (isCollected) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 1.5;
      roundRect(sX, sY, stampWidth, stampH, 16, true, true);
    } else {
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      roundRect(sX, sY, stampWidth, stampH, 16, true, true);
      ctx.setLineDash([]);
    }

    const badgeSize = 54;
    const badgeCenterX = sX + stampWidth / 2;
    const badgeCenterY = sY + 40;

    if (isCollected) {
      const badgeGrad = ctx.createLinearGradient(
        badgeCenterX - badgeSize / 2,
        badgeCenterY - badgeSize / 2,
        badgeCenterX + badgeSize / 2,
        badgeCenterY + badgeSize / 2
      );
      badgeGrad.addColorStop(0, '#f59e0b');
      badgeGrad.addColorStop(1, '#ea580c');
      ctx.fillStyle = badgeGrad;
      ctx.beginPath();
      ctx.arc(badgeCenterX, badgeCenterY, badgeSize / 2, 0, Math.PI * 2);
      ctx.fill();

      const svgIcon = emotionSvgMap[key];
      if (svgIcon && svgIcon.naturalWidth > 0) {
        ctx.drawImage(svgIcon, badgeCenterX - 18, badgeCenterY - 18, 36, 36);
      }
    } else {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(badgeCenterX, badgeCenterY, badgeSize / 2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(badgeCenterX, badgeCenterY, 10, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = isCollected ? '#0f172a' : '#94a3b8';
    ctx.font = 'bold 14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(info.word, badgeCenterX, sY + 86);

    ctx.fillStyle = isCollected ? '#92400e' : '#94a3b8';
    ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.fillText(
      isCollected ? info.koreanMeaning.split(',')[0] : '미획득',
      badgeCenterX,
      sY + 107
    );
    ctx.textAlign = 'left';
  });

  // Dashed Divider 2
  const divider2Y = stampsBoxY + stampH + 20;
  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(margin + 20, divider2Y);
  ctx.lineTo(margin + cardW - 20, divider2Y);
  ctx.stroke();
  ctx.setLineDash([]);

  // 6. Memorable Scene & Learner's Written Reflection Section
  const sceneAreaY = divider2Y + 22;
  const sceneThumbW = 320;
  const sceneThumbH = 220;
  const sceneX = margin + 28;

  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 2;
  roundRect(sceneX, sceneAreaY, sceneThumbW, sceneThumbH, 18, true, true);

  try {
    let imgToDraw: HTMLImageElement | null = null;
    if (sceneImageElement && sceneImageElement.complete && sceneImageElement.naturalWidth > 0) {
      imgToDraw = sceneImageElement;
    } else {
      const fullResImg = new Image();
      fullResImg.src = selectedScene.image;
      await new Promise<void>((resolve) => {
        if (fullResImg.complete && fullResImg.naturalWidth > 0) {
          resolve();
        } else {
          fullResImg.onload = () => resolve();
          fullResImg.onerror = () => resolve();
          setTimeout(resolve, 800);
        }
      });
      if (fullResImg.complete && fullResImg.naturalWidth > 0) {
        imgToDraw = fullResImg;
      } else if (sceneImageElement) {
        imgToDraw = sceneImageElement;
      }
    }

    if (imgToDraw) {
      ctx.save();
      ctx.beginPath();
      roundRect(sceneX + 5, sceneAreaY + 5, sceneThumbW - 10, sceneThumbH - 10, 14, false, false);
      ctx.clip();

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const naturalW = imgToDraw.naturalWidth || 800;
      const naturalH = imgToDraw.naturalHeight || 600;
      const targetW = sceneThumbW - 10;
      const targetH = sceneThumbH - 10;

      const imgAspect = naturalW / naturalH;
      const targetAspect = targetW / targetH;
      let sx = 0;
      let sy = 0;
      let sw = naturalW;
      let sh = naturalH;

      if (imgAspect > targetAspect) {
        sw = naturalH * targetAspect;
        sx = (naturalW - sw) / 2;
      } else {
        sh = naturalW / targetAspect;
        sy = (naturalH - sh) / 2;
      }

      ctx.drawImage(imgToDraw, sx, sy, sw, sh, sceneX + 5, sceneAreaY + 5, targetW, targetH);
      ctx.restore();

      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      roundRect(sceneX + 12, sceneAreaY + sceneThumbH - 34, 68, 22, 6, true, false);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Page ${selectedScene.pageNumber}`, sceneX + 46, sceneAreaY + sceneThumbH - 19);
      ctx.textAlign = 'left';
    }
  } catch (err) {
    console.warn('Canvas scene image draw note:', err);
  }

  // Right Side: Memorable Scene Title & Learner's Final Reflection Sentence
  const reflTextX = sceneX + sceneThumbW + 28;
  const reflW = margin + cardW - reflTextX - 28;

  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('MEMORABLE SCENE (기억에 남는 장면)', reflTextX, sceneAreaY + 26);

  ctx.fillStyle = '#0f172a';
  ctx.font = '900 21px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(selectedScene.koreanTitle, reflTextX, sceneAreaY + 55);

  ctx.fillStyle = '#64748b';
  ctx.font = '14px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(selectedScene.title, reflTextX, sceneAreaY + 78);

  const sentenceSectionY = sceneAreaY + 114;
  ctx.fillStyle = '#94a3b8';
  ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText('MY STORY REFLECTION (나의 감상 한 문장)', reflTextX, sentenceSectionY);

  // Reflection quote card
  ctx.fillStyle = '#fffbeb';
  ctx.strokeStyle = '#fcd34d';
  ctx.lineWidth = 1.5;
  roundRect(reflTextX, sentenceSectionY + 12, reflW, 96, 16, true, true);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 16px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  const lines = wrapCanvasText(ctx, `"${passData.reflectionSentence}"`, reflW - 32);
  lines.forEach((line, idx) => {
    ctx.fillText(line, reflTextX + 16, sentenceSectionY + 42 + idx * 24);
  });

  // Footer ribbon
  ctx.textAlign = 'right';
  ctx.fillStyle = '#059669';
  ctx.font = 'bold 12px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
  ctx.fillText(
    `✔ OFFICIAL EMOTION EXPRESS PASS · ${collectedCount}/4 STAMPS`,
    margin + cardW - 28,
    H - margin - 18
  );
  ctx.textAlign = 'left';

  return canvas;
}
