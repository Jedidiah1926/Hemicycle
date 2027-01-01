# 세계 메이커 업데이트 로그 초안

버전 번호와 공통 업데이트 로그는 통합 담당자가 정합니다.

## 한국어

- **세계 메이커**가 생겼습니다. 지도 그림이나 GIS 자료에서 시작해 육지와 바다, 프로빈스, 주와 권역, 고도, 기후와 강, 지형, 국가, 인구와 도시를 정하고 시나리오로 내보냅니다.
- 자료가 없어도 시드 하나로 세계를 통째로 만들 수 있습니다. 같은 시드는 늘 같은 세계가 됩니다.
- 불러온 고도와 직접 고친 값은 자동 생성이 바꾸지 않습니다.
- 새로 여는 파일: GeoTIFF, 16비트 PNG 고도맵, SHP 묶음(DBF · PRJ · ZIP), WebP, JPEG, SVG, CSV. 맵 메이커와 세계 지도에서도 열립니다.
- GIS 자료의 좌표계와 경도 180도 경계를 처리합니다.
- 색 지도를 열면 번진 색, 겹친 색, 너무 작은 영역을 알려 줍니다. 색상표는 CSV로 주고받습니다.
- 프로빈스 경계를 붓으로 고치고 나누고 합칠 수 있습니다. 지형별 색도 바꿀 수 있습니다.
- 큰 파일을 여는 동안 진행률이 보이고 취소할 수 있습니다. 실패해도 지금 지도는 그대로입니다.
- 시나리오 메이커의 시작 나라에 만든 세계를 바로 넣을 수 있습니다.
- 지형에 **고원**을 더했습니다.
- 예전 지도와 세이브는 그대로 열립니다.

## English

- Added the **World maker**. Start from a map picture or GIS data, set land and sea, provinces, states and regions, height, climate and rivers, terrain, countries, people, and cities, then export a playable scenario.
- No data? Generate a whole world from a seed. The same seed always gives the same world.
- Generation never overwrites imported heights or values you set yourself.
- New file types: GeoTIFF, 16-bit PNG heightmaps, Shapefile sets (DBF, PRJ, ZIP), WebP, JPEG, SVG, and CSV. They also open in the Map maker and the in-game world map.
- GIS coordinate systems and the 180° meridian are handled.
- Colour maps are checked for blended colours, duplicates, and areas that are too small. Colour tables can be exported and imported as CSV.
- Edit province borders with a brush, split and merge provinces, and change terrain colours.
- Large files show progress and can be cancelled. If an import fails, your current map stays as it was.
- Add a world you made directly as a start in the Scenario maker.
- Added the **plateau** terrain type.
- Existing maps and saves open as before.
