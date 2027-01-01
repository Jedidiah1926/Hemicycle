require('./fixtures/i18n-node.cjs')
const {test}=require('node:test'),assert=require('node:assert/strict')
const M=require('../js/map-import.js'),D=require('../js/world-map-data.js')
const square=[[0,0],[5,0],[5,5],[0,5],[0,0]]
test('GeoJSON holes, islands, duplicate IDs, safe attributes, north up',()=>{
 const f={type:'Feature',id:1,properties:{name:'A',fill:'#123abc',state:'X',onclick:'bad'},
  geometry:{type:'MultiPolygon',coordinates:[[square,square.map(([x,y])=>[x/4+1,y/4+1])],[square.map(([x,y])=>[x+6,y])]]}}
 const s=D.read(M.json('map',{type:'FeatureCollection',features:[f,f]}))
 const [a,b]=s.preset.district.svgMap.shapes
 assert.notEqual(a.key,b.key)
 assert.equal(a.attrs['fill-rule'],'evenodd')
 assert.equal(a.attrs.d.match(/M/g).length,3)
 assert.match(a.attrs.d,/^M0 909/)
 assert.equal(a.attrs.onclick,undefined)
 assert.equal(s.extra.provinceGeography[a.key].terrainColor,'#123abc')
})
test('TopoJSON chooses subdivisions, decodes deltas and stitches reversed edges',()=>{
 const poly={type:'Polygon',arcs:[[0,-2]]}
 const m=M.json('test',{type:'Topology',objects:{land:poly,parts:{type:'GeometryCollection',geometries:[poly,poly]}},
  arcs:[[[0,0],[1,0],[0,1]],[[0,0],[0,1],[1,0]]],transform:{scale:[2,1],translate:[20,15]}})
 assert.equal(m.district.svgMap.shapes.length,2)
 assert.equal(m.district.svgMap.shapes[0].attrs.d,'M0 1000L2000 1000L2000 0L0 0Z')
})
test('SHP reads a polygon and rejects truncated record lengths',()=>{
 const buf=new ArrayBuffer(236),v=new DataView(buf)
 v.setInt32(0,9994);v.setInt32(24,118);v.setInt32(28,1000,true);v.setInt32(32,5,true)
 v.setInt32(100,1);v.setInt32(104,64);v.setInt32(108,5,true)
 v.setInt32(144,1,true);v.setInt32(148,5,true)
 square.flat().forEach((c,i)=>v.setFloat64(156+i*8,c,true))
 assert.equal(M.shp('a',buf).district.svgMap.shapes[0].key,'gis_1')
 v.setInt32(104,63)
 assert.throws(()=>M.shp('a',buf))
})
test('reject non-polygons, missing arcs and unclosed rings',()=>{
 for(const bad of [{type:'Point',coordinates:[0,1]},{type:'Topology',objects:{x:{type:'Polygon',arcs:[[1]]}},arcs:[square]},
  {type:'Polygon',coordinates:[square.slice(0,4)]}]) assert.throws(()=>M.json('bad',bad))
})
