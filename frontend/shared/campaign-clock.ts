// Calendar math for the campaign-owned clock. No wall clock or DOM dependency.
type ClockMode = 'turn' | 'realtime'
interface CampaignClock { mode: ClockMode; day: number; hour: number; turn: number; paused: boolean; speed: number }
interface CampaignTimeSource { time?: { mode?: unknown; startDate?: string; startHour?: unknown; defaultSpeed?: PropertyKey } }

(function (root: ScriptRoot) {
    'use strict';
    const SPEED_MS = {1:2000,2:1000,3:500,4:250,5:100};
    const Cal = (typeof module!=='undefined'&&module.exports?require('./calendar.js'):root.HemiCalendar) as {
        hours: number; parts(day: number): { y: number; m: number; d: number }; toDay(y: number, m: number, d: number): number
        split(key: number): { y: number; m: number; d: number }; valid(y: number, m: number, d: number): boolean; named(y: number, m: number, d: number): string
    };
    const whole = (v: unknown): v is number => Number.isInteger(v);
    function dayFromDate(text: unknown): number | null {
        const m=/^(-?\d{4})-(\d{2})-(\d{2})$/.exec(String(text||''));if(!m)return null;
        const y=+m[1],month=+m[2],day=+m[3];if(!y||y>9999)return null; // 음수 연도는 기원전(-43 = 기원전 44년)
        return Cal.valid(y,month,day)?Cal.toDay(y,month,day):null;
    }
    const parts=(day: number): { y: number; m: number; d: number }=>Cal.parts(day);
    const inRange=(day: number)=>{const y=parts(day).y;return y>=-9999&&y<=9999;};
    function dateKey(day: number) {const p=parts(day);return p.y*10000+p.m*100+p.d;}
    function dayFromKey(value: unknown): number | null {if(!Number.isFinite(value))return null;const {y,m,d}=Cal.split(value as number);return y>=-9999&&y<=9999&&Cal.valid(y,m,d)?Cal.toDay(y,m,d):null;}
    function config(data: CampaignTimeSource | null | undefined) {
        const t=data?.time||{};
        return {mode:(t.mode==='realtime'?'realtime':'turn') as ClockMode,startDate:t.startDate||'',startHour:whole(t.startHour)&&t.startHour>=0&&t.startHour<=23?t.startHour:0,defaultSpeed:Object.hasOwn(SPEED_MS,t.defaultSpeed as PropertyKey)?Number(t.defaultSpeed):1};
    }
    function normalize(value: unknown, data: CampaignTimeSource | null | undefined, worldDate?: unknown): CampaignClock {
        const cfg=config(data),s: Record<string, unknown>=value&&typeof value==='object'?value as Record<string, unknown>:{};
        const day=whole(s.day)&&inRange(s.day)?s.day:dayFromDate(cfg.startDate)??dayFromKey(worldDate)??dayFromDate('2000-01-01')!;
        return {mode:cfg.mode,day,hour:cfg.mode==='turn'?0:Math.min(Cal.hours-1,whole(s.hour)&&s.hour>=0?s.hour:cfg.startHour),
            turn:whole(s.turn)&&Number.isSafeInteger(s.turn)&&s.turn>=0?s.turn:0,paused:true,speed:Object.hasOwn(SPEED_MS,s.speed as PropertyKey)?Number(s.speed):cfg.defaultSpeed};
    }
    function advance(clock: CampaignClock): CampaignClock | null {
        const next={...clock};
        if(next.mode==='turn'){next.day++;next.turn++;next.hour=0;}
        else {next.hour++;if(next.hour>=Cal.hours){next.hour=0;next.day++;}}
        if(!inRange(next.day))return null;
        return next;
    }
    // minute: 날짜 창에서 정한 분 — 시계는 한 시간씩 가고 분은 그대로 둔다 (본편 실시간 진행에서만)
    function label(clock: CampaignClock,minute=0) {const p=parts(clock.day);return (Cal.named(p.y,p.m,p.d)||i18n('sim.campaignClock.1', { y: p.y, m: p.m, v: p.d }))+(clock.mode==='realtime'?` ${String(clock.hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`:(" " + i18n('sim.campaignClock.2', { turn: clock.turn+1 })));}
    const api={SPEED_MS,dayFromDate,dayFromKey,dateKey,parts,config,normalize,advance,label};
    if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.HemiCampaignClock=api;
})((typeof window === 'undefined' ? globalThis : window) as unknown as ScriptRoot);
