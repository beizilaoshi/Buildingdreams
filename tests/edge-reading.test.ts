import {it,expect} from 'vitest';
import {edgeReadingUrl} from '../src/main/services/edge-reading';
it('opens HTTPS pages through the Edge protocol and rejects local or executable schemes',()=>{expect(edgeReadingUrl('https://modrinth.com/modpack/example')).toBe('microsoft-edge:https://modrinth.com/modpack/example');for(const url of ['file:///C:/Windows','javascript:alert(1)','http://example.com','https://user:secret@example.com'])expect(()=>edgeReadingUrl(url)).toThrow();});
