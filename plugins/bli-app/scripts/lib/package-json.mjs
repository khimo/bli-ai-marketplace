export function setDependency(e,n,d,c){const i=n==="dependencies"?"devDependencies":"dependencies";if(e[i]&&d in e[i])delete e[i][d];e[n]={...e[n]??{},[d]:c};return e}
