/**
 * Boyamadan önce çalışır (DESIGN.md · Vitrin girişi). Oturumda vitrine ilk gelişte `data-entrance` koyar;
 * kenar çubuğundaki logo parçaları bununla oynar. İşaret 2 sn sonra kalkar, kenar çubuğu daraltılıp
 * açılınca logo yeniden oynamasın. Depolama kapalıysa hiç oynamaz.
 */
export const ENTRANCE_SCRIPT = `try{if(location.pathname==="/"&&!sessionStorage.getItem("entrance")){sessionStorage.setItem("entrance","1");var h=document.documentElement;h.dataset.entrance="";setTimeout(function(){delete h.dataset.entrance},2000)}}catch(e){}`;
