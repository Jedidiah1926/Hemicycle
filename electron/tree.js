// 폴더 복사 · 옮기기. fs.cpSync를 쓰지 않는다 — Windows에서 경로에 한글이 있으면 Node 22가 통째로 죽는다 (오류로 잡히지도 않음)
const fs = require('fs'), path = require('path');
// 이미 있는 파일은 두고 넘어간다. 고친 시각은 그대로 옮긴다
function copyTree(src, dst) {
    const st = fs.lstatSync(src);
    if (st.isDirectory()) {
        fs.mkdirSync(dst, { recursive: true });
        for (const f of fs.readdirSync(src)) copyTree(path.join(src, f), path.join(dst, f));
        return;
    }
    try {
        if (st.isSymbolicLink()) { fs.symlinkSync(fs.readlinkSync(src), dst); return; }
        if (!st.isFile()) return;
        fs.copyFileSync(src, dst, fs.constants.COPYFILE_EXCL); fs.utimesSync(dst, st.atime, st.mtime);
    } catch (e) { if (e.code !== 'EEXIST') throw e; }
}
// 다른 드라이브면 이름 바꾸기가 안 되므로 다 복사한 뒤에 원본을 지운다. dst는 아직 없는 이름이어야 한다
function moveTree(src, dst) {
    try { fs.renameSync(src, dst); } catch (e) { copyTree(src, dst); fs.rmSync(src, { recursive: true }); }
}
module.exports = { copyTree, moveTree };
