# Zone3D Desktop

Zone3D la ban desktop ca nhan (tieng Viet) dua tren [Chili3D](https://github.com/xiangechen/chili3d), phat hanh theo giay phep AGPL-3.0 (xem LICENSE). Ghi cong tac gia Chili3D goc duoc giu nguyen.

## v1.3.6 (2026-12-22)
- Plugin "Mat bang 2D -> 3D" (ban thu): ve tuong tren mat bang 2D co kich thuoc, dat cua di/cua so len tuong keo doi vi tri, nut Dung 3D dun tuong khoet cua, quay lai 2D sua roi dung lai (thay nhom 3D cu), chuyen nen trang/den, mat bang mau 5x12, luu/mo mat bang .json. Chua co noi that/cau thang/mai/tran.

## v1.3.5 (2026-12-19)
- Doi het chu Chili3D hien thi cho nguoi dung thanh Zone3D (UI, menu, HDSD, manifest plugin, ten che do dieu huong kem migration). Giu attribution AGPL-3.0 trong LICENSE/README va thu muc du lieu cu de khong mat token/du lieu.
- Agent Live: khi AI ve qua MCP (run_program), tung vat hien dan theo thu tu kem highlight, panel tien do goc duoi-trai, nut bat/tat + toc do, camera tu fit. Replay toi da ~10 giay, khong ban undo.
- Plugin PCCC: nhap dai/rong/cao + loai khong gian, tu bo tri sprinkler, dau bao khoi/nhiet, den EXIT/su co, binh chua chay, tu/hong nuoc, ong chinh/nhanh; bang khoi luong copy/CSV. Bo tri tham khao theo TCVN 7336/5738, can tham duyet PCCC truoc khi thi cong.

## v1.3.4 (2026-12-18)
- Plugin Kho vat lieu: doc kho Nano/Lam/Tran cuc bo (mac dinh `D:\Kho Zone 3D`), cat van, ap len vat dang chon, chinh repeat. Anh kho khong nam trong repo.

## v1.3.0 (2026-12-17)
- Doi ten Chili3D -> Zone3D, icon moi.
- Theme nen xanh neon anh hong.
- Plugin "Thu vien Revit": duyet/tim file .RFA trong kho local (mac dinh `D:\Khorevit-KienTruc`), chen vat dung parametric (cua so, cua di, curtain wall, ban le tan, thang may, cau thang) va sua truc tiep rong/cao/sau/mau/do trong suot kinh. Luu y: file .RFA khong nhap hinh hoc truc tiep duoc; plugin dung ten file trong kho + mau parametric chinh sua duoc. File .RFA cua kho khong nam trong repo nay.

## Cap nhat
App kiem tra `version.json` tren repo nay. Ban doi ten exe/icon dat `requiresFullInstall: true` — can tai ban cai day du thay vi cap nhat tai cho.
