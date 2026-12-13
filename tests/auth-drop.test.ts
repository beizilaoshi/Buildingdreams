import {expect,test} from 'vitest';
import {externalAuthDrop} from '../src/shared/auth-drop';
test('authlib-injector drag URI decodes only a bounded HTTPS API root',()=>{
  expect(externalAuthDrop('authlib-injector:yggdrasil-server:'+encodeURIComponent('https://littleskin.cn/api/yggdrasil'))).toBe('https://littleskin.cn/api/yggdrasil');
  expect(externalAuthDrop('authlib-injector:yggdrasil-server:https://example.org/api/')).toBe('https://example.org/api/');
  for(const value of ['https://example.org','authlib-injector:yggdrasil-server:%','authlib-injector:yggdrasil-server:http://example.org','authlib-injector:yggdrasil-server:https://u:p@example.org','authlib-injector:yggdrasil-server:javascript:alert(1)'])expect(externalAuthDrop(value)).toBeNull();
});
