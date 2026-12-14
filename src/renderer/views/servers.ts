import {api,button,e,heading,panel} from '../ui';

export function servers(): HTMLElement {
  const page=e('div','toolbox-page servers-page');
  page.append(heading('服务器推荐','找到值得一起冒险的世界。'));
  page.append(e('p','server-section-note','此分区服务器官方指定启动器'));
  const empty=panel('推荐服务器','推荐名单还在准备中。');
  empty.classList.add('server-empty');
  empty.append(
    e('p','muted','目前没有经过确认的推荐服务器。加入社区，可以先和其他玩家交流玩法与服务器信息。'),
    button('加入筑梦 QQ 群 ↗',()=>api('app.openCommunity',undefined),'primary'),
  );
  page.append(empty);
  return page;
}
