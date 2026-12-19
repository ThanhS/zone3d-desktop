# Kho vật liệu (material-library)

Plugin Zone3D: đọc kho ảnh mẫu vật liệu trên máy (mặc định
`D:\Kho Zone 3D`, gồm 3 thư mục con `Nano`, `Lam`, `Trần`), hiện lưới
thumbnail theo mã, bấm một mẫu để áp vân lên node đang chọn.

- Ảnh gốc giữ nguyên. Bản texture đã cắt phần vân (bỏ logo/banner quanh
  tấm mẫu Nano/Lam; Trần giữ hoa văn) do app desktop tạo và lưu riêng
  vào `<kho>\_textures\<nhóm>\<mã>.jpg`.
- Material tạo trong document mang tên `Nano P37`, `Lam LST529`,
  `Trần AK20 - Hoàng Gia`… và được tái sử dụng khi bấm lại cùng mẫu.
- Chỉnh được repeat X/Y trong panel trước khi bấm mẫu.
- Cần mở bằng app desktop Zone3D (bản web không đọc được thư mục kho).
  Cầu nối IPC: `material-library-api.cjs` trong shell Electron.
