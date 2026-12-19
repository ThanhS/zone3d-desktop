// Cau noi nho giua trang Zone3D va app desktop: chi mo dung 1 ham
// kiem tra cap nhat cho nut "Update" o man hinh chinh.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("chili3dDesktop", {
  checkForUpdate: () => ipcRenderer.invoke("chili3d:check-for-update"),
  // Plugin "Thu vien Revit": chi liet ke metadata .rfa trong kho cuc bo
  // (main process khoa duong dan trong thu muc kho, xem revit-library-api.cjs).
  revitLibrary: {
    list: (options) => ipcRenderer.invoke("revit-library:list", options),
  },
  // Plugin "Kho vat lieu": liet ke anh Nano/Lam/Tran trong kho cuc bo va
  // lay thumbnail/texture da cat van (main khoa duong dan trong kho,
  // xem material-library-api.cjs).
  materialLibrary: {
    list: (options) => ipcRenderer.invoke("material-library:list", options),
    image: (options) => ipcRenderer.invoke("material-library:image", options),
  },
});
