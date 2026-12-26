import {describe,it,expect} from 'vitest';
import {tally,overs,runRate,bucket,points} from './engine.js';
describe('cricket calculations',()=>{
 it('counts wides and no-balls as runs but not legal deliveries',()=>{expect(tally({runs:0,extras:1,extraType:'wide'})).toMatchObject({totalRuns:1,legal:false});expect(tally({runs:4,extras:1,extraType:'no-ball'})).toMatchObject({totalRuns:5,legal:false})});
 it('counts legal deliveries and counts run-outs as wickets',()=>{expect(tally({runs:2,extras:1,extraType:'bye'})).toMatchObject({totalRuns:3,legal:true});expect(tally({runs:0,extras:0,wicket:true,dismissalType:'run out'}).wicket).toBe(true)});
 it('formats overs and run rate from legal balls',()=>{expect(overs(17)).toBe('2.5');expect(runRate(15,10)).toBe(9)});
 it('scores exact, adjacent and distant buckets',()=>{expect(bucket(10)).toBe('6-10');expect(points('6-10','6-10')).toBe(10);expect(points('0-5','6-10')).toBe(3);expect(points('0-5','11+')).toBe(0)});
});
