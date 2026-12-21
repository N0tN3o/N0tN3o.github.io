document.addEventListener('DOMContentLoaded', () => {
    // ==============================================
    // SHARED INITIALISERS
    // ==============================================
    initMobileMenu();
    initFooterYear();

    // ==============================================
    // DYNAMIC EMAIL SUBJECT
    // ==============================================
    const subjectSelect = document.getElementById('page-subject');
    const subjectHidden = document.getElementById('formSubject');
    if (subjectSelect && subjectHidden) {
        const labels = {
            general: 'General',
            job: 'Job Opportunity',
            freelance: 'Freelance',
            collaboration: 'Collaboration'
        };
        subjectSelect.addEventListener('change', () => {
            subjectHidden.value = 'Portfolio Inquiry: ' + (labels[subjectSelect.value] || 'General');
        });
    }

    // ==============================================
    // HCAPTCHA THEME SYNC
    // The captcha has a light and a dark look: match the page theme at load.
    // ==============================================
    const captchaEl = document.querySelector('.h-captcha');
    if (captchaEl) {
        const theme = document.documentElement.getAttribute('data-theme') || 'dark';
        captchaEl.setAttribute('data-theme', theme.endsWith('light') ? 'light' : 'dark');
    }
});
