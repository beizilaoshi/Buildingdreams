import { showLink } from '../components/link-room';
import { updateCard } from '../components/updates';
import { showHelp } from '../components/help-center';
import { errorReports } from '../components/error-reports';
import { api, e, button, heading, panel, notify } from "../ui";
import {projectCredits} from '../../shared/project-credits';
const COMMUNITY_GROUP = "638500178";
async function copyCommunity() {
  await api("app.copyCommunityGroup", undefined);
  notify(`群号 ${COMMUNITY_GROUP} 已复制`, { kind: "success" });
}
export function about() {
  const node = e("div",'about-page');
  const hero=e('header','about-hero');
  const brand=document.createElement('img');brand.src='./assets/logos/zhumeng-mengmiao.png';brand.alt='筑梦启动器';brand.width=76;brand.height=76;
  const introduction=e('div','about-introduction');introduction.append(e('span','about-eyebrow','ZHUMENG LAUNCHER'),heading('筑梦启动器','让每一个世界，从梦开始。'));
  const shortcuts=e('div','about-shortcuts');shortcuts.append(button('帮助与支持',showHelp,'quiet'),button('EasyTier 联机',showLink,'quiet'));
  hero.append(brand,introduction,shortcuts);node.append(hero);
  const credits=panel('使用或借鉴的项目','感谢这些项目为筑梦提供的技术支持与设计启发。');
  credits.className='project-credits';
  const projects=e('div','project-credits-grid');
  for(const project of projectCredits){
    const link=document.createElement('a');link.className='project-credit';link.href=project.url;
    link.setAttribute('aria-label',`${project.name} · 打开项目地址`);
    link.onclick=event=>{event.preventDefault();void api('app.openProject',project.id).catch(notify);};
    const logo=document.createElement('img');logo.src=`./assets/projects/${project.logo}`;logo.alt=`${project.name} Logo`;logo.width=44;logo.height=44;
    const copy=e('div','project-credit-copy');copy.append(e('strong','',`${project.name} ↗`),e('p','muted',project.description),e('span','project-credit-url',project.url.replace('https://','')));
    link.append(logo,copy);projects.append(link);
  }
  credits.append(projects);
  const card = panel("杯艺宣", "筑梦启动器开发者");
  card.classList.add("developer-card");
  const avatar = e("div", "developer-avatar", "杯");
  const identity=e('div','about-developer-identity'),identityText=e('div','about-developer-name');
  identityText.append(...Array.from(card.children));identity.append(avatar,identityText);card.append(identity);
  const community = panel("社区交流群", "加入筑梦交流群，反馈问题与交流玩法");
  community.classList.add("community-card");
  const actions = e("div", "community-actions");
  actions.append(
    button(
      "添加社区交流群 ↗",
      () => api("app.openCommunity", undefined),
      "primary",
    ),
    button("复制群号", copyCommunity, "text-button"),
  );
  community.append(
    e("p", "muted", `QQ 群号：${COMMUNITY_GROUP}`),
    actions,
  );
  card.append(
    e("p", "muted", "用细节照顾每一次出发，用热爱连接每一个世界。"),
    button(
      "GitHub · 杯艺宣 ↗",
      () => api("app.openDeveloper", undefined),
      "primary",
    ),
  );
  const people=e('div','about-people');people.append(card,community);node.append(people);
  const updates=document.createElement('details');updates.className='about-updates';
  const updateSummary=e('summary','about-update-summary');updateSummary.append(e('strong','','版本与更新'),e('span','muted','检查版本、更新渠道与自动检查设置'),e('span','about-expand','⌄'));
  updates.append(updateSummary,updateCard());node.append(updates);
  const special=panel('特别鸣谢');
  special.append(button('杯艺宣 ↗',()=>api('app.openDeveloper',undefined),'quiet'));
  const sponsors=panel('赞助者名单');
  sponsors.append(e('p','muted','暂无赞助者。感谢每一份关注与支持。'));
  sponsors.append(button('在爱发电支持筑梦 ↗',()=>api('app.openSponsor',undefined),'quiet sponsor-link'));
  const supporters=e('div','about-supporters');supporters.append(special,sponsors);node.append(supporters,credits);
  const thanks=e('footer','about-thanks');
  thanks.append(e('h2','','感谢每一份热爱与分享'),e('p','','感谢以上项目的原作者、贡献者，以及所有分享代码、知识与灵感的开源伙伴。'),e('p','','也感谢每一位参与测试、提出建议、耐心反馈问题的玩家。筑梦的每一步，都有你们的帮助。'),e('span','muted','愿每一个世界，都能从梦开始。'));
  node.append(thanks);
  const copyright=e('section','about-copyright');
  copyright.append(e('h2','','梦喵版权声明'),e('p','','© 2026 龚震宇。梦喵角色相关作品的权利与授权范围，以梦喵作品归档仓库的 NOTICE 与 LICENSE 为准。'),e('p','','仓库公开展示不等于授予使用许可。除法定合理使用外，使用、转载、展示或商业用途均须事先取得书面授权；不得擅自修改、去除署名或用于 AI 训练。'),button('查看梦喵作品与授权声明 ↗',()=>api('app.openProject','mengmiao-copyright'),'text-button'));
  node.append(copyright,errorReports());
  return node;
}

