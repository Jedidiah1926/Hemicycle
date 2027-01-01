# 업데이트 로그 초안: 사용자 콘텐츠와 모드 호환성

공통 업데이트 로그에는 넣지 않았습니다. 통합할 때 버전에 맞추어 옮겨 주세요.

## 한국어

- 모드가 나오지 않는 까닭을 게임 안에서 볼 수 있습니다. 설정 › 모드와 국가 › 결정 › 모드에 읽지 못한 파일, 까닭, 할 일이 나옵니다.
- 파일을 열지 못하면 몇째 줄이 깨졌는지, 더 새 버전의 게임이 필요한지, 다른 종류의 파일인지 알려 줍니다.
- 시나리오와 챌린지를 시작하기 전에 필요한 모드 · DLC · 게임 버전을 확인합니다.
- 모드를 끄거나 지워도 그 모드가 예약한 이벤트를 세이브에 남겨 둡니다. 다시 켜면 이어집니다.
- 세이브에서 쓰던 모드의 버전이 내려갔거나 크게 바뀌면 시작할 때 알려 줍니다.
- 글자 형식이 다른 파일은 열기 전에 묻습니다. UTF-16 파일은 바로 읽습니다.
- 맥에서 만든 한글 이름의 모드 파일을 찾지 못하던 문제를 고쳤습니다.
- 넣은 모드나 언어 팩의 목록이 깨졌을 때 원래 기록을 덮어쓰던 문제를 고쳤습니다.
- 지도 파일을 열지 못했을 때 엉뚱한 글이 나오던 문제를 고쳤습니다.
- 지나치게 큰 파일과 압축을 풀면 크게 부푸는 파일을 막습니다.
- 테마 모드가 바깥 주소의 파일을 부르지 못하게 하는 검사를 강화했습니다.

## English

- You can now see in the game why a mod is missing. Settings › Mods and Country › Decisions › Mods list the files that could not be read, the reason, and what to do.
- When a file cannot be opened, the game tells you which line is broken, whether you need a newer version of the game, or whether it is a different kind of file.
- Scenarios and challenges check for required mods, DLC and game version before they start.
- Events scheduled by a mod stay in your save when the mod is turned off or removed. They resume when you turn it back on.
- The game warns you at the start if a mod used in your save is now an older version or has changed a lot.
- The game asks before opening a file with an unexpected text encoding. UTF-16 files open directly.
- Fixed mod files with Korean names made on a Mac not being found.
- Fixed the original record being overwritten when the list of added mods or language packs was damaged.
- Fixed an unrelated message appearing when a map file could not be opened.
- Files that are too large, or that expand too much when unpacked, are now refused.
- Strengthened the check that keeps theme mods from loading files from outside addresses.
