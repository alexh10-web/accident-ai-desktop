const {contextBridge,ipcRenderer}=require('electron');contextBridge.exposeInMainWorld('accident',{predict:data=>ipcRenderer.invoke('predict',data)});
