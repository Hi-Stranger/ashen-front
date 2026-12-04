let activeAd;

export async function watchRewardedAd() {
  if (activeAd) return 'cancelled';

  const dialog = document.createElement('dialog');
  dialog.className = 'rewarded-ad';
  dialog.setAttribute('aria-labelledby', 'rewarded-ad-title');
  dialog.innerHTML = `<div class="rewarded-ad-header"><h2 id="rewarded-ad-title">灰烬防线上映预告</h2>
    <form method="dialog"><button aria-label="关闭视频">×</button></form></div>
    <video playsinline muted preload="auto" disablepictureinpicture aria-label="灰烬防线宣传视频"></video>
    <p>完整观看后领取奖励</p>`;
  const video = dialog.querySelector('video');
  video.muted = true;
  video.src = `${import.meta.env.BASE_URL}art/ashen-front-promo.mp4`;

  activeAd = dialog;
  const focused = document.activeElement;
  document.body.append(dialog);
  try {
    return await new Promise((resolve) => {
      dialog.addEventListener('close', () => resolve('cancelled'), { once: true });
      video.addEventListener('error', () => resolve('unavailable'), { once: true });
      video.addEventListener('ended', () => {
        const played = video.played;
        const complete = dialog.open && Number.isFinite(video.duration) && video.duration > 0 &&
          played.length === 1 && played.start(0) <= 0.1 && played.end(0) >= video.duration - 0.1;
        resolve(complete ? 'completed' : 'cancelled');
      }, { once: true });
      dialog.showModal();
      video.play().catch(() => resolve('unavailable'));
    });
  } finally {
    video.pause();
    dialog.close();
    dialog.remove();
    activeAd = undefined;
    if (focused?.isConnected) focused.focus({ preventScroll: true });
  }
}
