// 여기까지가 본편의 기본 함수다. 뒤의 기능 파일들은 아래 함수를 차례로 감싸 자기 화면을 다시 그린다.
// 한 기능이 실패해도 나머지가 이어지게 겹마다 가둔다 (frontend/src/recovery.tsx).
// 함수 선언은 접근자로 바꿀 수 없어, 이 이름들은 정의할 때 globalThis.이름 = function … 으로 적는다.
HemiGameUI.isolateLayers(['refreshUI', 'switchSubTab', 'switchMainTab', 'elecSwitchSub'], ['setAppState', 'advanceNationDate']);
