import { useEffect, useState } from 'react';
import { AppBar } from './pages/main-page/components/app-bar/AppBar';
import { ContextMenu } from './pages/main-page/components/context-menu/ContextMenu';
import { AppConfirmDialog } from './pages/main-page/components/dialogs/AppConfirmDialog';
import { AppLoading } from './pages/main-page/components/loadings/AppLoading';
import { MainPage } from './pages/main-page/MainPage';
import { WebGPUHelper } from './pages/main-page/helpers/resource-manager-helper/WebGPUHelper';

function App(){
    const [inited, setInited] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const task = async () => {
            await WebGPUHelper.getInstance().init();
            if(cancelled) return;
            setInited(true);
        }
        task();
        return () => {
            cancelled = true;
        }
    }, []);

    return(
        !inited ?
        <div></div> :
        <div className="flex flex-col h-screen w-screen overflow-hidden">
            <AppBar />
            <MainPage />
            <ContextMenu />
            <AppLoading />
            <AppConfirmDialog />
        </div>
    );
}

export default App
