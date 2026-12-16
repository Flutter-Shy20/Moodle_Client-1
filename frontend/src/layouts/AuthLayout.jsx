import LanguagePicker from '@/components/simple/LanguagePicker';
import ThemePicker from '@/components/simple/ThemePicker';
import { Outlet, useLocation } from 'react-router-dom';
import bannerImage from '@/assets/img/img02.jpg';
import { useTranslation } from 'react-i18next';
import MainLogo from '@/components/custom/MainLogo';
import { PATHS } from '@/router/paths';

function AuthLayout() {
    const { t } = useTranslation();
    const location = useLocation();

    if (location.pathname === PATHS.auth.login) {
        return <Outlet />;
    }

    return (
        <div className='min-h-full bg-background xl:p-4 flex flex-col'>
            <div className='bg-card flex-1 min-h-150 rounded-xs flex'>
                <div className='w-full lg:w-1/2 flex flex-col items-center py-6 px-6'>
                    <div className="max-w-100 sm:w-100 h-full flex flex-col gap-16">
                        <div className='flex flex-col gap-4 flex-1 text-left'>
                            <div className="text-left">
                                <MainLogo size={35} />
                            </div>
                            <Outlet />
                        </div>
                        <div className='flex flex-col gap-1'>
                            <div className='flex-center-center gap-2 text-muted-foreground'>
                                <ThemePicker />
                                <LanguagePicker />
                            </div>
                            <div className="text-center text-xs text-muted-foreground leading-relaxed">
                                <span>&copy;2026 Moodle Client. {t("authFooter.reserved")}.</span>
                                <span>&nbsp;&bull;&nbsp;</span>
                                <a href="/terms" className='hover:text-primary'>{t("authFooter.terms")}</a>
                                <span>&nbsp;&bull;&nbsp;</span>
                                <a href="/policy" className='hover:text-primary'>{t("authFooter.policy")}</a>
                            </div>
                        </div>
                    </div>
                </div>
                <div 
                    className='hidden lg:block w-1/2 bg-cover bg-center bg-no-repeat rounded-bl-[10rem]' 
                    style={{ backgroundImage: `url(${bannerImage})` }}
                >
                </div>
            </div>
        </div>
    );
}

export default AuthLayout;
