import { outfitList } from './appearances.js';
import { Battle } from './battle.js';
import { skills, skillById, stages } from './config.js';
import { activeSkin, outfitCopies, outfitStars, OUTFIT_MAX_STARS, stats } from './profile.js';
import { asset, icon, modal, skillArt } from './views.js';

const outfitSkills = { field: 'rifle', frost: 'rime', ember: 'ember', dusk: 'needle' };
const catalogue = outfitList.map(([id, name, color]) => ({ id, name, color, skill: outfitSkills[id] ?? id }));
const outfitsById = new Map(catalogue.map((look) => [look.id, look]));
export const outfitsFor = (filter) => catalogue.filter((look) => filter === 'all' || look.skill === filter);
const filterLabel = (key) => key === 'all' ? '全部' : skillById[key].name;
const outfitArt = ({ id }) => asset(`scout-${id}.webp`);

export function outfitRoomView() {
  return `<dialog class="outfit-dialog" aria-label="角色时装"><div class="outfit-room">
    <div class="outfit-architecture" aria-hidden="true">
      <div class="outfit-ceiling"></div><div class="outfit-wall"></div><div class="outfit-floor"></div>
    </div>
    <section class="outfit-stage" aria-label="时装展示">
      <div class="outfit-title" aria-live="polite">
        <h2></h2>
        <div class="outfit-stars" role="img">${icon('star').repeat(OUTFIT_MAX_STARS)}</div>
      </div>
      <div class="outfit-platform" aria-hidden="true"></div>
      <div class="outfit-spotlight" aria-hidden="true"></div>
      ${catalogue.map((look) => `<img class="outfit-scout" data-look="${look.id}" src="${outfitArt(look)}"
        alt="${look.name}" width="360" height="520" draggable="false" hidden>`).join('')}
      ${[-1, 1].map((step) => `<button class="outfit-arrow ${step < 0 ? 'outfit-prev' : 'outfit-next'}" data-action="outfit-step"
        data-id="${step}" aria-label="${step < 0 ? '上一套时装' : '下一套时装'}">${icon('chevron')}</button>`).join('')}
    </section>
    <div class="outfit-actions">
      <button class="outfit-effect" data-action="outfit-effect" aria-haspopup="dialog">
        <span><strong></strong><small>技能效果预览</small></span>
        <span class="outfit-effect-icon"></span>
      </button>
      <small class="outfit-requirement">${icon('shirt')}同款时装 <b></b></small>
      <div class="outfit-buttons">
        <button class="armory-gold outfit-progress"></button>
        <button class="armory-chip outfit-equip" data-action="skin"></button>
      </div>
    </div>
    <section class="outfit-catalogue" aria-label="时装列表">
      <div class="outfit-filter">
        <button data-action="outfit-filter-toggle" aria-expanded="false" aria-controls="outfit-filters">${icon('chevron')}<span></span></button>
        <div id="outfit-filters" class="outfit-filters" hidden>
          ${['all', ...skills.map(({ id }) => id)].map((key) => `<button data-action="outfit-filter" data-id="${key}">
            ${key === 'all' ? icon('list') : skillArt(key)}${filterLabel(key)}</button>`).join('')}
        </div>
      </div>
      <div class="outfit-strip">
        ${catalogue.map((look) => `<button class="outfit-tile" style="--tile-accent:${look.color}"
          data-action="outfit-preview" data-id="${look.id}">
          <img src="${outfitArt(look)}" alt="" width="360" height="520" draggable="false">
          <span class="outfit-tile-mark"></span><span class="outfit-tile-name">${look.name}</span></button>`).join('')}
      </div>
    </section>
    <footer class="outfit-dock">
      <button class="outfit-back" data-action="close" aria-label="返回角色" autofocus>${icon('back')}</button>
      <span class="outfit-dock-tab is-active">${icon('shirt')}时装</span>
      <span class="outfit-dock-tab">${icon('zap')}技能</span>
    </footer>
  </div></dialog>`;
}

export function syncOutfitRoom(dialog, p, { id, filter }) {
  const look = outfitsById.get(id);
  const skill = skillById[look.skill];
  const outfits = outfitsFor(filter);
  const index = outfits.indexOf(look);
  const equipped = activeSkin(p)[0];
  const current = id === equipped;
  const stars = outfitStars(p, id);
  const copies = outfitCopies(p, id);
  const maxed = stars === OUTFIT_MAX_STARS;
  const select = (selector) => dialog.querySelector(selector);
  select('.outfit-room').style.setProperty('--outfit-color', look.color);
  select('.outfit-title h2').textContent = look.name;
  const starsView = select('.outfit-stars');
  starsView.setAttribute('aria-label', `${stars} / ${OUTFIT_MAX_STARS} 星`);
  [...starsView.children].forEach((star, index) => star.classList.toggle('is-lit', index < stars));
  for (const portrait of dialog.querySelectorAll('.outfit-scout')) portrait.hidden = portrait.dataset.look !== id;
  select('.outfit-prev').disabled = index === 0;
  select('.outfit-next').disabled = index === outfits.length - 1;
  const effect = select('.outfit-effect');
  effect.setAttribute('aria-label', `预览${skill.name}技能效果`);
  effect.querySelector('strong').textContent = skill.name;
  const effectIcon = select('.outfit-effect-icon');
  if (effectIcon.dataset.skill !== skill.id) {
    effectIcon.dataset.skill = skill.id;
    effectIcon.innerHTML = skillArt(skill.id);
  }
  const material = select('.outfit-requirement');
  material.classList.toggle('is-short', !copies && !maxed);
  material.querySelector('b').textContent = maxed ? copies : `${copies} / 1`;
  const progress = select('.outfit-progress');
  progress.dataset.action = stars ? 'outfit-upgrade' : 'outfit-activate';
  progress.dataset.id = id;
  progress.disabled = maxed;
  progress.textContent = maxed ? '已满星' : stars ? '升级' : '激活';
  const equip = select('.outfit-equip');
  equip.dataset.id = id;
  equip.hidden = !stars;
  equip.disabled = current || !stars;
  equip.textContent = current ? '使用中' : '穿戴';
  const filterButton = select('[data-action="outfit-filter-toggle"]');
  filterButton.setAttribute('aria-label', `按技能筛选 · ${filterLabel(filter)}`);
  filterButton.querySelector('span').textContent = filterLabel(filter);
  for (const option of dialog.querySelectorAll('[data-action="outfit-filter"]')) {
    option.setAttribute('aria-pressed', String(option.dataset.id === filter));
  }
  for (const tile of dialog.querySelectorAll('.outfit-tile')) {
    const item = outfitsById.get(tile.dataset.id);
    const worn = item.id === equipped;
    const locked = !outfitStars(p, item.id);
    tile.hidden = !outfits.includes(item);
    tile.classList.toggle('is-locked', locked);
    tile.setAttribute('aria-pressed', String(id === item.id));
    tile.setAttribute('aria-label', `${item.name}${worn ? ' · 使用中' : locked ? ' · 未激活' : ''}`);
    const mark = tile.querySelector('.outfit-tile-mark');
    mark.hidden = !worn && !locked;
    mark.innerHTML = icon(worn ? 'check' : 'lock');
  }
}

export function outfitEffectView(p, id) {
  const battle = new Battle(stages[0], stats(p), 1);
  const skill = battle.weaponSpec(outfitsById.get(id).skill);
  const number = (value) => Number(value.toFixed(2));
  return modal('技能效果预览', `<div class="outfit-effect-summary">
    ${skillArt(skill.id)}<div><strong>${skill.name}</strong><p>${skill.description}</p></div>
    </div>
    <p class="outfit-effect-caption">按当前配置计算的局内基础属性</p>
    <dl class="outfit-effect-levels">${Array.from({ length: skill.maxLevel }, (_, index) => {
      const weapon = { level: index + 1, evolved: false };
      const shot = battle.buildShot(skill, weapon);
      return `<div><dt>${weapon.level} 级</dt><dd>${shot.directDamage === undefined ? '伤害' : '爆炸伤害'} <b>${number(shot.damage)}</b>
        · 冷却 <b>${number(battle.cooldownFor(skill, weapon))}</b> 秒</dd></div>`;
    }).join('')}</dl>`, { className: 'armory-modal outfit-effect-modal', titleId: 'outfit-effect-title' });
}
