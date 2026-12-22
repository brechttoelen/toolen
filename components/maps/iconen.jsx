'use client';

// Systeemsymbolen: Tabler Icons (MIT, https://tabler.io/icons), één soort voor de hele app: lijniconen op een raster van 24,
// lijn 1,75, ronde uiteinden. Als SVG in de code: geen plug-in. Achter elke naam staat de naam in Tabler.
// Nieuw symbool nodig? Neem het uit Tabler (outline) en voeg het hier toe onder een Nederlandse naam.
// Bestaat het niet in Tabler (kabelgoot, camerakraan, Heras met doek …)? Teken het in dezelfde stijl: raster 24, alleen lijnen,
// geen vulling. Die staan onderaan bij 'Eigen tekeningen'.
const PADEN = {
  "parkeren": "<path d=\"M3 5a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-14\" /><path d=\"M10 16v-8h2.667c.736 0 1.333 .895 1.333 2s-.597 2 -1.333 2h-2.667\" />", // parking
  "wolk": "<path d=\"M6.657 18c-2.572 0 -4.657 -2.007 -4.657 -4.483c0 -2.475 2.085 -4.482 4.657 -4.482c.393 -1.762 1.794 -3.2 3.675 -3.773c1.88 -.572 3.956 -.193 5.444 1c1.488 1.19 2.162 3.007 1.77 4.769h.99c1.913 0 3.464 1.56 3.464 3.486c0 1.927 -1.551 3.487 -3.465 3.487h-11.878\" />", // cloud
  "wind": "<path d=\"M5 8h8.5a2.5 2.5 0 1 0 -2.34 -3.24\" /><path d=\"M3 12h15.5a2.5 2.5 0 1 1 -2.34 3.24\" /><path d=\"M4 16h5.5a2.5 2.5 0 1 1 -2.34 3.24\" />", // wind
  "sneeuw": "<path d=\"M10 4l2 1l2 -1\" /><path d=\"M12 2v6.5l3 1.72\" /><path d=\"M17.928 6.268l.134 2.232l1.866 1.232\" /><path d=\"M20.66 7l-5.629 3.25l.01 3.458\" /><path d=\"M19.928 14.268l-1.866 1.232l-.134 2.232\" /><path d=\"M20.66 17l-5.629 -3.25l-2.99 1.738\" /><path d=\"M14 20l-2 -1l-2 1\" /><path d=\"M12 22v-6.5l-3 -1.72\" /><path d=\"M6.072 17.732l-.134 -2.232l-1.866 -1.232\" /><path d=\"M3.34 17l5.629 -3.25l-.01 -3.458\" /><path d=\"M4.072 9.732l1.866 -1.232l.134 -2.232\" /><path d=\"M3.34 7l5.629 3.25l2.99 -1.738\" />", // snowflake
  "selecteer": "<path d=\"M7.904 17.563a1.2 1.2 0 0 0 2.228 .308l2.09 -3.093l4.907 4.907a1.067 1.067 0 0 0 1.509 0l1.047 -1.047a1.067 1.067 0 0 0 0 -1.509l-4.907 -4.907l3.113 -2.09a1.2 1.2 0 0 0 -.309 -2.228l-13.582 -3.904l3.904 13.563\" />", // pointer
  "hand": "<path d=\"M8 13v-7.5a1.5 1.5 0 0 1 3 0v6.5\" /><path d=\"M11 5.5v-2a1.5 1.5 0 1 1 3 0v8.5\" /><path d=\"M14 5.5a1.5 1.5 0 0 1 3 0v6.5\" /><path d=\"M17 7.5a1.5 1.5 0 0 1 3 0v8.5a6 6 0 0 1 -6 6h-2h.208a6 6 0 0 1 -5.012 -2.7a69.74 69.74 0 0 1 -.196 -.3c-.312 -.479 -1.407 -2.388 -3.286 -5.728a1.5 1.5 0 0 1 .536 -2.022a1.867 1.867 0 0 1 2.28 .28l1.47 1.47\" />", // hand-stop
  "gebouw": "<path d=\"M3 21l18 0\" /><path d=\"M9 8l1 0\" /><path d=\"M9 12l1 0\" /><path d=\"M9 16l1 0\" /><path d=\"M14 8l1 0\" /><path d=\"M14 12l1 0\" /><path d=\"M14 16l1 0\" /><path d=\"M5 21v-16a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v16\" />", // building
  "punt": "<path d=\"M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" /><path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" />", // circle-dot
  "bouwers": "<path d=\"M3 21v-13l9 -4l9 4v13\" /><path d=\"M13 13h4v8h-10v-6h6\" /><path d=\"M13 21v-9a1 1 0 0 0 -1 -1h-2a1 1 0 0 0 -1 1v3\" />", // building-warehouse
  "streetview": "<path d=\"M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0\" /><path d=\"M6 21v-2a4 4 0 0 1 4 -4h2.5\" /><path d=\"M21.121 20.121a3 3 0 1 0 -4.242 0c.418 .419 1.125 1.045 2.121 1.879c1.051 -.89 1.759 -1.516 2.121 -1.879\" /><path d=\"M19 18v.01\" />", // user-pin
  "tent": "<path d=\"M11 14l4 6h6l-9 -16l-9 16h6l4 -6\" />", // tent
  "lijn": "<path d=\"M4 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M16 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M7.5 16.5l9 -9\" />", // line
  "vlak": "<path d=\"M10 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M17 8a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M3 11a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M13 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M6.5 9.5l3.5 -3\" /><path d=\"M14 5.5l3 1.5\" /><path d=\"M18.5 10l-2.5 7\" /><path d=\"M13.5 17.5l-7 -5\" />", // polygon
  "rechthoek": "<path d=\"M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-10\" />", // rectangle
  "kader": "<path d=\"M4 6v-1a1 1 0 0 1 1 -1h1m5 0h2m5 0h1a1 1 0 0 1 1 1v1m0 5v2m0 5v1a1 1 0 0 1 -1 1h-1m-5 0h-2m-5 0h-1a1 1 0 0 1 -1 -1v-1m0 -5v-2\" />", // marquee-2
  "schaar": "<path d=\"M3 7a3 3 0 1 0 6 0a3 3 0 1 0 -6 0\" /><path d=\"M3 17a3 3 0 1 0 6 0a3 3 0 1 0 -6 0\" /><path d=\"M8.6 8.6l10.4 10.4\" /><path d=\"M8.6 15.4l10.4 -10.4\" />", // scissors
  "verder": "<path d=\"M20 12l-10 0\" /><path d=\"M20 12l-4 4\" /><path d=\"M20 12l-4 -4\" /><path d=\"M4 4l0 16\" />", // arrow-bar-right
  "evenwijdig": "<path d=\"M5 10h14\" /><path d=\"M5 14h14\" />", // equal
  "cirkel": "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" />", // circle
  "veelhoek": "<path d=\"M19.875 6.27a2.225 2.225 0 0 1 1.125 1.948v7.284c0 .809 -.443 1.555 -1.158 1.948l-6.75 4.27a2.269 2.269 0 0 1 -2.184 0l-6.75 -4.27a2.225 2.225 0 0 1 -1.158 -1.948v-7.285c0 -.809 .443 -1.554 1.158 -1.947l6.75 -3.98a2.33 2.33 0 0 1 2.25 0l6.75 3.98h-.033\" />", // hexagon
  "ellips": "<path d=\"M6 12a6 9 0 1 0 12 0a6 9 0 1 0 -12 0\" />", // oval
  "sector": "<path d=\"M12 3v9h9\" /><path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" />", // chart-pie-2
  "vrijehand": "<path d=\"M3 15c2 3 4 4 7 4s7 -3 7 -7s-3 -7 -6 -7s-5 1.5 -5 4s2 5 6 5s8.408 -2.453 10 -5\" />", // scribble
  "tekst": "<path d=\"M4 20l3 0\" /><path d=\"M14 20l7 0\" /><path d=\"M6.9 15l6.9 0\" /><path d=\"M10.2 6.3l5.8 13.7\" /><path d=\"M5 20l6 -16l2 0l7 16\" />", // typography
  "element": "<path d=\"M4 4h6v6h-6l0 -6\" /><path d=\"M14 4h6v6h-6l0 -6\" /><path d=\"M4 14h6v6h-6l0 -6\" /><path d=\"M14 17a3 3 0 1 0 6 0a3 3 0 1 0 -6 0\" />", // category
  "meten": "<path d=\"M19.875 12c.621 0 1.125 .512 1.125 1.143v5.714c0 .631 -.504 1.143 -1.125 1.143h-15.875a1 1 0 0 1 -1 -1v-5.857c0 -.631 .504 -1.143 1.125 -1.143h15.75\" /><path d=\"M9 12v2\" /><path d=\"M6 12v3\" /><path d=\"M12 12v3\" /><path d=\"M18 12v3\" /><path d=\"M15 12v2\" /><path d=\"M3 3v4\" /><path d=\"M3 5h18\" /><path d=\"M21 3v4\" />", // ruler-measure
  "ongedaan": "<path d=\"M9 14l-4 -4l4 -4\" /><path d=\"M5 10h11a4 4 0 1 1 0 8h-1\" />", // arrow-back-up
  "opnieuw": "<path d=\"M15 14l4 -4l-4 -4\" /><path d=\"M19 10h-11a4 4 0 1 0 0 8h1\" />", // arrow-forward-up
  "terug": "<path d=\"M5 12l14 0\" /><path d=\"M5 12l6 6\" /><path d=\"M5 12l6 -6\" />", // arrow-left
  "oog": "<path d=\"M10 12a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" /><path d=\"M21 12c-2.4 4 -5.4 6 -9 6c-3.6 0 -6.6 -2 -9 -6c2.4 -4 5.4 -6 9 -6c3.6 0 6.6 2 9 6\" />", // eye
  "oogdicht": "<path d=\"M10.585 10.587a2 2 0 0 0 2.829 2.828\" /><path d=\"M16.681 16.673a8.717 8.717 0 0 1 -4.681 1.327c-3.6 0 -6.6 -2 -9 -6c1.272 -2.12 2.712 -3.678 4.32 -4.674m2.86 -1.146a9.055 9.055 0 0 1 1.82 -.18c3.6 0 6.6 2 9 6c-.666 1.11 -1.379 2.067 -2.138 2.87\" /><path d=\"M3 3l18 18\" />", // eye-off
  "slot": "<path d=\"M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-6\" /><path d=\"M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0\" /><path d=\"M8 11v-4a4 4 0 1 1 8 0v4\" />", // lock
  "slotopen": "<path d=\"M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2l0 -6\" /><path d=\"M11 16a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" /><path d=\"M8 11v-5a4 4 0 0 1 8 0\" />", // lock-open
  "plus": "<path d=\"M12 5l0 14\" /><path d=\"M5 12l14 0\" />", // plus
  "klok": "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0\" /><path d=\"M12 7v5l3 3\" />", // clock
  "prullenbak": "<path d=\"M4 7l16 0\" /><path d=\"M10 11l0 6\" /><path d=\"M14 11l0 6\" /><path d=\"M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2 -2l1 -12\" /><path d=\"M9 7v-3a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v3\" />", // trash
  "navigeer": "<path d=\"M3 19a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" /><path d=\"M19 7a2 2 0 1 0 0 -4a2 2 0 0 0 0 4\" /><path d=\"M11 19h5.5a3.5 3.5 0 0 0 0 -7h-8a3.5 3.5 0 0 1 0 -7h4.5\" />", // route
  "lagen": "<path d=\"M12 4l-8 4l8 4l8 -4l-8 -4\" /><path d=\"M4 12l8 4l8 -4\" /><path d=\"M4 16l8 4l8 -4\" />", // stack-2
  "boek": "<path d=\"M3 19a9 9 0 0 1 9 0a9 9 0 0 1 9 0\" /><path d=\"M3 6a9 9 0 0 1 9 0a9 9 0 0 1 9 0\" /><path d=\"M3 6l0 13\" /><path d=\"M12 6l0 13\" /><path d=\"M21 6l0 13\" />", // book
  "lijstje": "<path d=\"M9 6l11 0\" /><path d=\"M9 12l11 0\" /><path d=\"M9 18l11 0\" /><path d=\"M5 6l0 .01\" /><path d=\"M5 12l0 .01\" /><path d=\"M5 18l0 .01\" />", // list
  "bliksem": "<path d=\"M13 3l0 7l6 0l-8 11l0 -7l-6 0l8 -11\" />", // bolt
  "vlam": "<path d=\"M12 10.941c2.333 -3.308 .167 -7.823 -1 -8.941c0 3.395 -2.235 5.299 -3.667 6.706c-1.43 1.408 -2.333 3.294 -2.333 5.588c0 3.704 3.134 6.706 7 6.706c3.866 0 7 -3.002 7 -6.706c0 -1.712 -1.232 -4.403 -2.333 -5.588c-2.084 3.353 -3.257 3.353 -4.667 2.235\" />", // flame
  "stekker": "<path d=\"M9.785 6l8.215 8.215l-2.054 2.054a5.81 5.81 0 1 1 -8.215 -8.215l2.054 -2.054\" /><path d=\"M4 20l3.5 -3.5\" /><path d=\"M15 4l-3.5 3.5\" /><path d=\"M20 9l-3.5 3.5\" />", // plug
  "penseel": "<path d=\"M3 21v-4a4 4 0 1 1 4 4h-4\" /><path d=\"M21 3a16 16 0 0 0 -12.8 10.2\" /><path d=\"M21 3a16 16 0 0 1 -10.2 12.8\" /><path d=\"M10.6 9a9 9 0 0 1 4.4 4.4\" />", // brush
  "vlag": "<path d=\"M5 5a5 5 0 0 1 7 0a5 5 0 0 0 7 0v9a5 5 0 0 1 -7 0a5 5 0 0 0 -7 0v-9\" /><path d=\"M5 21v-7\" />", // flag
  "feedback": "<path d=\"M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12\" /><path d=\"M12 8v3\" /><path d=\"M12 14v.01\" />", // message-report
  "bord": "<path d=\"M8 21h4\" /><path d=\"M10 21v-10\" /><path d=\"M10 6v-3\" /><path d=\"M6 6h10l2 2.5l-2 2.5h-10l0 -5\" />", // sign-right
  "vink": "<path d=\"M5 12l5 5l10 -10\" />", // check
  "instellingen": "<path d=\"M10.325 4.317c.426 -1.756 2.924 -1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543 -.94 3.31 .826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756 .426 1.756 2.924 0 3.35a1.724 1.724 0 0 0 -1.066 2.573c.94 1.543 -.826 3.31 -2.37 2.37a1.724 1.724 0 0 0 -2.572 1.065c-.426 1.756 -2.924 1.756 -3.35 0a1.724 1.724 0 0 0 -2.573 -1.066c-1.543 .94 -3.31 -.826 -2.37 -2.37a1.724 1.724 0 0 0 -1.065 -2.572c-1.756 -.426 -1.756 -2.924 0 -3.35a1.724 1.724 0 0 0 1.066 -2.573c-.94 -1.543 .826 -3.31 2.37 -2.37c1 .608 2.296 .07 2.572 -1.065\" /><path d=\"M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0\" />", // settings
  "plan": "<path d=\"M12 18.5l-3 -1.5l-6 3v-13l6 -3l6 3l6 -3v7.5\" /><path d=\"M9 4v13\" /><path d=\"M15 7v5.5\" /><path d=\"M21.121 20.121a3 3 0 1 0 -4.242 0c.418 .419 1.125 1.045 2.121 1.879c1.051 -.89 1.759 -1.516 2.121 -1.879\" /><path d=\"M19 18v.01\" />", // map-2
  "scherm": "<path d=\"M4 8v-2a2 2 0 0 1 2 -2h2\" /><path d=\"M4 16v2a2 2 0 0 0 2 2h2\" /><path d=\"M16 4h2a2 2 0 0 1 2 2v2\" /><path d=\"M16 20h2a2 2 0 0 0 2 -2v-2\" />", // maximize
  "pijlomlaag": "<path d=\"M12 5l0 14\" /><path d=\"M18 13l-6 6\" /><path d=\"M6 13l6 6\" />", // arrow-down
  "draailinks": "<path d=\"M15 4.55a8 8 0 0 0 -6 14.9m0 -4.45v5h-5\" /><path d=\"M18.37 7.16l0 .01\" /><path d=\"M13 19.94l0 .01\" /><path d=\"M16.84 18.37l0 .01\" /><path d=\"M19.37 15.1l0 .01\" /><path d=\"M19.94 11l0 .01\" />", // rotate-2
  "draairechts": "<path d=\"M9 4.55a8 8 0 0 1 6 14.9m0 -4.45v5h5\" /><path d=\"M5.63 7.16l0 .01\" /><path d=\"M4.06 11l0 .01\" /><path d=\"M4.63 15.1l0 .01\" /><path d=\"M7.16 18.37l0 .01\" /><path d=\"M11 19.94l0 .01\" />", // rotate-clockwise-2
  "kopie": "<path d=\"M7 9.667a2.667 2.667 0 0 1 2.667 -2.667h8.666a2.667 2.667 0 0 1 2.667 2.667v8.666a2.667 2.667 0 0 1 -2.667 2.667h-8.666a2.667 2.667 0 0 1 -2.667 -2.667l0 -8.666\" /><path d=\"M4.012 16.737a2.005 2.005 0 0 1 -1.012 -1.737v-10c0 -1.1 .9 -2 2 -2h10c.75 0 1.158 .385 1.5 1\" />", // copy
  "voor": "<path d=\"M12 4l-8 4l8 4l8 -4l-8 -4\" fill=\"currentColor\" /><path d=\"M8 14l-4 2l8 4l8 -4l-4 -2\" /><path d=\"M8 10l-4 2l8 4l8 -4l-4 -2\" />", // stack-front
  "achter": "<path d=\"M4 8l8 4l8 -4l-8 -4l-8 4\" /><path d=\"M12 16l-4 -2l-4 2l8 4l8 -4l-4 -2l-4 2\" fill=\"currentColor\" /><path d=\"M8 10l-4 2l4 2m8 0l4 -2l-4 -2\" />", // stack-back
  "kaart": "<path d=\"M3 7l6 -3l6 3l6 -3v13l-6 3l-6 -3l-6 3v-13\" /><path d=\"M9 4v13\" /><path d=\"M15 7v13\" />", // map
  "schild": "<path d=\"M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3\" />", // shield
  "camera": "<path d=\"M15 10l4.553 -2.276a1 1 0 0 1 1.447 .894v6.764a1 1 0 0 1 -1.447 .894l-4.553 -2.276v-4\" /><path d=\"M3 8a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-8a2 2 0 0 1 -2 -2l0 -8\" />", // video
  "tekenen": "<path d=\"M4 20h4l10.5 -10.5a2.828 2.828 0 1 0 -4 -4l-10.5 10.5v4\" /><path d=\"M13.5 6.5l4 4\" />", // pencil
  "druppel": "<path d=\"M7.502 19.423c2.602 2.105 6.395 2.105 8.996 0c2.602 -2.105 3.262 -5.708 1.566 -8.546l-4.89 -7.26c-.42 -.625 -1.287 -.803 -1.936 -.397a1.376 1.376 0 0 0 -.41 .397l-4.893 7.26c-1.695 2.838 -1.035 6.441 1.567 8.546\" />", // droplet
  "zoek": "<path d=\"M3 10a7 7 0 1 0 14 0a7 7 0 1 0 -14 0\" /><path d=\"M21 21l-6 -6\" />", // search
  "mijnplek": "<path d=\"M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0\" /><path d=\"M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0\" /><path d=\"M12 2l0 2\" /><path d=\"M12 20l0 2\" /><path d=\"M20 12l2 0\" /><path d=\"M2 12l2 0\" />", // current-location
  "fotocamera": "<path d=\"M5 7h1a2 2 0 0 0 2 -2a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-9a2 2 0 0 1 2 -2\" /><path d=\"M9 13a3 3 0 1 0 6 0a3 3 0 0 0 -6 0\" />", // camera
  "melding": "<path d=\"M10 5a2 2 0 0 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6\" /><path d=\"M9 17v1a3 3 0 0 0 6 0v-1\" /><path d=\"M21 6.727a11.05 11.05 0 0 0 -2.794 -3.727\" /><path d=\"M3 6.727a11.05 11.05 0 0 1 2.792 -3.727\" />", // bell-ringing
  "bel": "<path d=\"M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6\" /><path d=\"M9 17v1a3 3 0 0 0 6 0v-1\" />", // bell
  "collegas": "<path d=\"M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0\" /><path d=\"M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2\" /><path d=\"M16 3.13a4 4 0 0 1 0 7.75\" /><path d=\"M21 21v-2a4 4 0 0 0 -3 -3.85\" />", // users
  "kaartblad": "<path d=\"M3 7l6 -3l6 3l6 -3v13l-6 3l-6 -3l-6 3v-13\" /><path d=\"M9 4v13\" /><path d=\"M15 7v13\" />", // map
  "meer": "<path d=\"M4 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" /><path d=\"M11 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" /><path d=\"M18 12a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" />", // dots
  "beginscherm": "<path d=\"M19 8.71l-5.333 -4.148a2.666 2.666 0 0 0 -3.274 0l-5.334 4.148a2.665 2.665 0 0 0 -1.029 2.105v7.2a2 2 0 0 0 2 2h12a2 2 0 0 0 2 -2v-7.2c0 -.823 -.38 -1.6 -1.03 -2.105\" /><path d=\"M16 15c-2.21 1.333 -5.792 1.333 -8 0\" />", // smart-home
  "taak": "<path d=\"M9 11l3 3l8 -8\" /><path d=\"M20 12v6a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h9\" />", // checkbox
  "laptop": "<path d=\"M3 19l18 0\" /><path d=\"M5 7a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v8a1 1 0 0 1 -1 1h-12a1 1 0 0 1 -1 -1l0 -8\" />", // device-laptop
  "gebruiker": "<path d=\"M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0\" /><path d=\"M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2\" />", // user
  "link": "<path d=\"M9 15l6 -6\" /><path d=\"M11 6l.463 -.536a5 5 0 0 1 7.071 7.072l-.534 .464\" /><path d=\"M13 18l-.397 .534a5.068 5.068 0 0 1 -7.127 0a4.972 4.972 0 0 1 0 -7.071l.524 -.463\" />", // link
  "chevronlinks": "<path d=\"M15 6l-6 6l6 6\" />", // chevron-left
  "liniaal": "<path d=\"M17 3l4 4l-14 14l-4 -4l14 -14\" /><path d=\"M16 7l-1.5 -1.5\" /><path d=\"M13 10l-1.5 -1.5\" /><path d=\"M10 13l-1.5 -1.5\" /><path d=\"M7 16l-1.5 -1.5\" />", // ruler-2
  "verplaats": "<path d=\"M18 9l3 3l-3 3\" /><path d=\"M15 12h6\" /><path d=\"M6 9l-3 3l3 3\" /><path d=\"M3 12h6\" /><path d=\"M9 18l3 3l3 -3\" /><path d=\"M12 15v6\" /><path d=\"M15 6l-3 -3l-3 3\" /><path d=\"M12 3v6\" />", // arrows-move
  "vrachtwagen": "<path d=\"M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M5 17h-2v-11a1 1 0 0 1 1 -1h9v12m-4 0h6m4 0h2v-6h-8m0 -5h5l3 5\" />", // truck
  "bestelwagen": "<path d=\"M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M5 17h-2v-4m-1 -8h11v12m-4 0h6m4 0h2v-6h-8m0 -5h5l3 5\" /><path d=\"M3 9l4 0\" />", // truck-delivery
  "levering": "<path d=\"M2 3h1a2 2 0 0 1 2 2v10a2 2 0 0 0 2 2h15\" /><path d=\"M9 9a3 3 0 0 1 3 -3h4a3 3 0 0 1 3 3v2a3 3 0 0 1 -3 3h-4a3 3 0 0 1 -3 -3l0 -2\" /><path d=\"M7 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M16 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" />", // truck-loading
  "pakket": "<path d=\"M12 3l8 4.5l0 9l-8 4.5l-8 -4.5l0 -9l8 -4.5\" /><path d=\"M12 12l8 -4.5\" /><path d=\"M12 12l0 9\" /><path d=\"M12 12l-8 -4.5\" /><path d=\"M16 5.25l-8 4.5\" />", // package
  "doos": "<path d=\"M12 3l8 4.5l0 9l-8 4.5l-8 -4.5l0 -9l8 -4.5\" /><path d=\"M12 12l8 -4.5\" /><path d=\"M12 12l0 9\" /><path d=\"M12 12l-8 -4.5\" />", // box
  "werf": "<path d=\"M6 21h6\" /><path d=\"M9 21v-18l-6 6h18\" /><path d=\"M9 3l10 6\" /><path d=\"M17 9v4a2 2 0 1 1 -2 2\" />", // crane
  "gereedschap": "<path d=\"M7 10h3v-3l-3.5 -3.5a6 6 0 0 1 8 8l6 6a2 2 0 0 1 -3 3l-6 -6a6 6 0 0 1 -8 -8l3.5 3.5\" />", // tool
  "gereedschapskist": "<path d=\"M3 9a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-9\" /><path d=\"M8 7v-2a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v2\" />", // briefcase-2
  "kegel": "<path d=\"M4 20l16 0\" /><path d=\"M9.4 10l5.2 0\" /><path d=\"M7.8 15l8.4 0\" /><path d=\"M6 20l5 -15h2l5 15\" />", // traffic-cone
  "fiets": "<path d=\"M2 18a3 3 0 1 0 6 0a3 3 0 0 0 -6 0\" /><path d=\"M16 18a3 3 0 1 0 6 0a3 3 0 0 0 -6 0\" /><path d=\"M12 19v-4l-3 -3l5 -4l2 3h3\" /><path d=\"M13.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" />", // bike
  "loper": "<path d=\"M11.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M4 17l5 1l.75 -1.5\" /><path d=\"M15 21v-4l-4 -3l1 -6\" /><path d=\"M7 12v-3l5 -1l3 3l3 1\" />", // run
  "voetganger": "<path d=\"M11 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M7 21l3 -4\" /><path d=\"M16 21l-2 -4l-3 -3l1 -6\" /><path d=\"M6 12l2 -3l4 -1l3 3l3 1\" />", // walk
  "publiek": "<path d=\"M5 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M5 22v-5l-1 -1v-4a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4l-1 1v5\" /><path d=\"M15 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M15 22v-4h-2l2 -6a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1l2 6h-2v4\" />", // friends
  "groep": "<path d=\"M10 13a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" /><path d=\"M8 21v-1a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v1\" /><path d=\"M15 5a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" /><path d=\"M17 10h2a2 2 0 0 1 2 2v1\" /><path d=\"M5 5a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" /><path d=\"M3 13v-1a2 2 0 0 1 2 -2h2\" />", // users-group
  "info": "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0\" /><path d=\"M12 9h.01\" /><path d=\"M11 12h1v4h1\" />", // info-circle
  "waarschuwing": "<path d=\"M12 9v4\" /><path d=\"M10.363 3.591l-8.106 13.534a1.914 1.914 0 0 0 1.636 2.871h16.214a1.914 1.914 0 0 0 1.636 -2.87l-8.106 -13.536a1.914 1.914 0 0 0 -3.274 0\" /><path d=\"M12 16h.01\" />", // alert-triangle
  "video": "<path d=\"M4 6a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12\" /><path d=\"M8 4l0 16\" /><path d=\"M16 4l0 16\" /><path d=\"M4 8l4 0\" /><path d=\"M4 16l4 0\" /><path d=\"M4 12l16 0\" /><path d=\"M16 8l4 0\" /><path d=\"M16 16l4 0\" />", // movie
  "microfoon": "<path d=\"M9 5a3 3 0 0 1 3 -3a3 3 0 0 1 3 3v5a3 3 0 0 1 -3 3a3 3 0 0 1 -3 -3l0 -5\" /><path d=\"M5 10a7 7 0 0 0 14 0\" /><path d=\"M8 21l8 0\" /><path d=\"M12 17l0 4\" />", // microphone
  "muziek": "<path d=\"M3 17a3 3 0 1 0 6 0a3 3 0 0 0 -6 0\" /><path d=\"M13 17a3 3 0 1 0 6 0a3 3 0 0 0 -6 0\" /><path d=\"M9 17v-13h10v13\" /><path d=\"M9 8h10\" />", // music
  "eten": "<path d=\"M19 3v12h-5c-.023 -3.681 .184 -7.406 5 -12m0 12v6h-1v-3m-10 -14v17m-3 -17v3a3 3 0 1 0 6 0v-3\" />", // tools-kitchen-2
  "drank": "<path d=\"M8 21l8 0\" /><path d=\"M12 15l0 6\" /><path d=\"M17 3l1 7c0 3.012 -2.686 5 -6 5s-6 -1.988 -6 -5l1 -7h10\" /><path d=\"M6 10a5 5 0 0 1 6 0a5 5 0 0 0 6 0\" />", // glass-full
  "koffie": "<path d=\"M3 14c.83 .642 2.077 1.017 3.5 1c1.423 .017 2.67 -.358 3.5 -1c.83 -.642 2.077 -1.017 3.5 -1c1.423 -.017 2.67 .358 3.5 1\" /><path d=\"M8 3a2.4 2.4 0 0 0 -1 2a2.4 2.4 0 0 0 1 2\" /><path d=\"M12 3a2.4 2.4 0 0 0 -1 2a2.4 2.4 0 0 0 1 2\" /><path d=\"M3 10h14v5a6 6 0 0 1 -6 6h-2a6 6 0 0 1 -6 -6v-5\" /><path d=\"M16.746 16.726a3 3 0 1 0 .252 -5.555\" />", // coffee
  "beker": "<path d=\"M8 21l8 0\" /><path d=\"M12 17l0 4\" /><path d=\"M7 4l10 0\" /><path d=\"M17 4v8a5 5 0 0 1 -10 0v-8\" /><path d=\"M3 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M17 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" />", // trophy
  "ster": "<path d=\"M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873l-6.158 -3.245\" />", // star
  "ticket": "<path d=\"M15 5l0 2\" /><path d=\"M15 11l0 2\" /><path d=\"M15 17l0 2\" /><path d=\"M5 5h14a2 2 0 0 1 2 2v3a2 2 0 0 0 0 4v3a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-3a2 2 0 0 0 0 -4v-3a2 2 0 0 1 2 -2\" />", // ticket
  "winkel": "<path d=\"M3 21l18 0\" /><path d=\"M3 7v1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1m0 1a3 3 0 0 0 6 0v-1h-18l2 -4h14l2 4\" /><path d=\"M5 21l0 -10.15\" /><path d=\"M19 21l0 -10.15\" /><path d=\"M9 21v-4a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v4\" />", // building-store
  "hotel": "<path d=\"M5 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M22 17v-3h-20\" /><path d=\"M2 8v9\" /><path d=\"M12 14h10v-2a3 3 0 0 0 -3 -3h-7v5\" />", // bed
  "kantoor": "<path d=\"M3 21l18 0\" /><path d=\"M5 21v-14l8 -4v18\" /><path d=\"M19 21v-10l-6 -4\" /><path d=\"M9 9l0 .01\" /><path d=\"M9 12l0 .01\" /><path d=\"M9 15l0 .01\" /><path d=\"M9 18l0 .01\" />", // building-skyscraper
  "huis": "<path d=\"M5 12l-2 0l9 -9l9 9l-2 0\" /><path d=\"M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-7\" /><path d=\"M9 21v-6a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2v6\" />", // home
  "auto": "<path d=\"M5 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M5 17h-2v-6l2 -5h9l4 5h1a2 2 0 0 1 2 2v4h-2m-4 0h-6m-6 -6h15m-6 0v-5\" />", // car
  "bus": "<path d=\"M4 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M16 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M4 17h-2v-11a1 1 0 0 1 1 -1h14a5 7 0 0 1 5 7v5h-2m-4 0h-8\" /><path d=\"M16 5l1.5 7l4.5 0\" /><path d=\"M2 10l15 0\" /><path d=\"M7 5l0 5\" /><path d=\"M12 5l0 5\" />", // bus
  "trein": "<path d=\"M21 13c0 -3.87 -3.37 -7 -10 -7h-8\" /><path d=\"M3 15h16a2 2 0 0 0 2 -2\" /><path d=\"M3 6v5h17.5\" /><path d=\"M3 11v4\" /><path d=\"M8 11v-5\" /><path d=\"M13 11v-4.5\" /><path d=\"M3 19h18\" />", // train
  "helikopter": "<path d=\"M3 10l1 2h6\" /><path d=\"M12 9a2 2 0 0 0 -2 2v3c0 1.1 .9 2 2 2h7a2 2 0 0 0 2 -2c0 -3.31 -3.13 -5 -7 -5h-2\" /><path d=\"M13 9l0 -3\" /><path d=\"M5 6l15 0\" /><path d=\"M15 9.1v3.9h5.5\" /><path d=\"M15 19l0 -3\" /><path d=\"M19 19l-8 0\" />", // helicopter
  "politie": "<path d=\"M6 21v-2a4 4 0 0 1 4 -4h2\" /><path d=\"M22 16c0 4 -2.5 6 -3.5 6s-3.5 -2 -3.5 -6c1 0 2.5 -.5 3.5 -1.5c1 1 2.5 1.5 3.5 1.5\" /><path d=\"M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0\" />", // user-shield
  "beveiliging": "<path d=\"M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3\" /><path d=\"M11 11a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" /><path d=\"M12 12l0 2.5\" />", // shield-lock
  "ehbo": "<path d=\"M8 8v-2a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v2\" /><path d=\"M4 10a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -8\" /><path d=\"M10 14h4\" /><path d=\"M12 12v4\" />", // first-aid-kit
  "techniek": "<path d=\"M6 6m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0\" /><path d=\"M18 6m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0\" /><path d=\"M12 18m-2.5 0a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0\" /><path d=\"M8.5 6h7\" /><path d=\"M7.2 8.2l3.6 7.6\" /><path d=\"M16.8 8.2l-3.6 7.6\" />", // topologie
  "netwerkbox": "<path d=\"M3 4m0 3a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v2a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3z\" /><path d=\"M3 12m0 3a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v2a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3z\" /><path d=\"M7 8l0 .01\" /><path d=\"M7 16l0 .01\" />", // server
  "aplijn": "<path d=\"M4 19l16 -14\" /><path d=\"M7 16.4m-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0\" /><path d=\"M12 12m-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0\" /><path d=\"M17 7.6m-1.6 0a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0 -3.2 0\" />", // punten langs een lijn
  "wifi": "<path d=\"M12 18l.01 0\" /><path d=\"M9.172 15.172a4 4 0 0 1 5.656 0\" /><path d=\"M6.343 12.343a8 8 0 0 1 11.314 0\" /><path d=\"M3.515 9.515c4.686 -4.687 12.284 -4.687 17 0\" />", // wifi
  "satelliet": "<path d=\"M3.707 6.293l2.586 -2.586a1 1 0 0 1 1.414 0l5.586 5.586a1 1 0 0 1 0 1.414l-2.586 2.586a1 1 0 0 1 -1.414 0l-5.586 -5.586a1 1 0 0 1 0 -1.414\" /><path d=\"M6 10l-3 3l3 3l3 -3\" /><path d=\"M10 6l3 -3l3 3l-3 3\" /><path d=\"M12 12l1.5 1.5\" /><path d=\"M14.5 17a2.5 2.5 0 0 0 2.5 -2.5\" /><path d=\"M15 21a6 6 0 0 0 6 -6\" />", // satellite
  "radio": "<path d=\"M14 3l-9.371 3.749a1 1 0 0 0 -.629 .928v11.323a1 1 0 0 0 1 1h14a1 1 0 0 0 1 -1v-11a1 1 0 0 0 -1 -1h-14.5\" /><path d=\"M4 12h16\" /><path d=\"M7 12v-2\" /><path d=\"M17 16v.01\" /><path d=\"M13 16v.01\" />", // radio
  "telefoon": "<path d=\"M5 4h4l2 5l-2.5 1.5a11 11 0 0 0 5 5l1.5 -2.5l5 2v4a2 2 0 0 1 -2 2a16 16 0 0 1 -15 -15a2 2 0 0 1 2 -2\" />", // phone
  "chat": "<path d=\"M8 9h8\" /><path d=\"M8 13h6\" /><path d=\"M18 4a3 3 0 0 1 3 3v8a3 3 0 0 1 -3 3h-5l-5 3v-3h-2a3 3 0 0 1 -3 -3v-8a3 3 0 0 1 3 -3h12\" />", // message
  "document": "<path d=\"M14 3v4a1 1 0 0 0 1 1h4\" /><path d=\"M17 21h-10a2 2 0 0 1 -2 -2v-14a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2\" /><path d=\"M9 9l1 0\" /><path d=\"M9 13l6 0\" /><path d=\"M9 17l6 0\" />", // file-text
  "kalender": "<path d=\"M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12\" /><path d=\"M16 3v4\" /><path d=\"M8 3v4\" /><path d=\"M4 11h16\" />", // calendar
  "locatie": "<path d=\"M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0\" /><path d=\"M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0\" />", // map-pin
  "weg": "<path d=\"M4 19l4 -14\" /><path d=\"M16 5l4 14\" /><path d=\"M12 8v-2\" /><path d=\"M12 13v-2\" /><path d=\"M12 18v-2\" />", // road
  "vuilbak": "<path d=\"M12 17l-2 2l2 2\" /><path d=\"M10 19h9a2 2 0 0 0 1.75 -2.75l-.55 -1\" /><path d=\"M8.536 11l-.732 -2.732l-2.732 .732\" /><path d=\"M7.804 8.268l-4.5 7.794a2 2 0 0 0 1.506 2.89l1.141 .024\" /><path d=\"M15.464 11l2.732 .732l.732 -2.732\" /><path d=\"M18.196 11.732l-4.5 -7.794a2 2 0 0 0 -3.256 -.14l-.591 .976\" />", // recycle
  "schoonmaak": "<path d=\"M4 12a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v7a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2l0 -7\" /><path d=\"M6 10v-4a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v4\" /><path d=\"M15 7h.01\" /><path d=\"M18 9h.01\" /><path d=\"M18 5h.01\" /><path d=\"M21 3h.01\" /><path d=\"M21 7h.01\" /><path d=\"M21 11h.01\" /><path d=\"M10 7h1\" />", // spray
  "geld": "<path d=\"M7 15h-3a1 1 0 0 1 -1 -1v-8a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v3\" /><path d=\"M7 10a1 1 0 0 1 1 -1h12a1 1 0 0 1 1 1v8a1 1 0 0 1 -1 1h-12a1 1 0 0 1 -1 -1l0 -8\" /><path d=\"M12 14a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" />", // cash
  "zon": "<path d=\"M8 12a4 4 0 1 0 8 0a4 4 0 1 0 -8 0\" /><path d=\"M3 12h1m8 -9v1m8 8h1m-9 8v1m-6.4 -15.4l.7 .7m12.1 -.7l-.7 .7m0 11.4l.7 .7m-12.1 -.7l-.7 .7\" />", // sun
  "regen": "<path d=\"M7 18a4.6 4.4 0 0 1 0 -9a5 4.5 0 0 1 11 2h1a3.5 3.5 0 0 1 0 7\" /><path d=\"M11 13v2m0 3v2m4 -5v2m0 3v2\" />", // cloud-rain
  "vuur": "<path d=\"M4 21l16 -4\" /><path d=\"M20 21l-16 -4\" /><path d=\"M12 15a4 4 0 0 0 4 -4c0 -3 -2 -3 -2 -8c-4 2 -6 5 -6 8a4 4 0 0 0 4 4\" />", // campfire
  "raket": "<path d=\"M4 13a8 8 0 0 1 7 7a6 6 0 0 0 3 -5a9 9 0 0 0 6 -8a3 3 0 0 0 -3 -3a9 9 0 0 0 -8 6a6 6 0 0 0 -5 3\" /><path d=\"M7 14a6 6 0 0 0 -3 6a6 6 0 0 0 6 -3\" /><path d=\"M14 9a1 1 0 1 0 2 0a1 1 0 1 0 -2 0\" />", // rocket
  "gesprek": "<path d=\"M21 14l-3 -3h-7a1 1 0 0 1 -1 -1v-6a1 1 0 0 1 1 -1h9a1 1 0 0 1 1 1v10\" /><path d=\"M14 15v2a1 1 0 0 1 -1 1h-7l-3 3v-10a1 1 0 0 1 1 -1h2\" />", // messages
  "machine": "<path d=\"M3 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M12 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M7 17l5 0\" /><path d=\"M3 17v-6h13v6\" /><path d=\"M5 11v-4h4\" /><path d=\"M9 11v-6h4l3 6\" /><path d=\"M22 15h-3v-10\" /><path d=\"M16 13l3 0\" />", // forklift
  "lasso": "<path d=\"M4.028 13.252c-.657 -.972 -1.028 -2.078 -1.028 -3.252c0 -3.866 4.03 -7 9 -7s9 3.134 9 7s-4.03 7 -9 7c-1.913 0 -3.686 -.464 -5.144 -1.255\" /><path d=\"M3 15a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M5 17c0 1.42 .316 2.805 1 4\" />", // lasso
  "herhaal": "<path d=\"M4 12v-3a3 3 0 0 1 3 -3h13m-3 -3l3 3l-3 3\" /><path d=\"M20 12v3a3 3 0 0 1 -3 3h-13m3 3l-3 -3l3 -3\" />", // repeat
  "materiaal": "<path d=\"M7 16.5l-5 -3l5 -3l5 3v5.5l-5 3l0 -5.5\" /><path d=\"M2 13.5v5.5l5 3\" /><path d=\"M7 16.545l5 -3.03\" /><path d=\"M17 16.5l-5 -3l5 -3l5 3v5.5l-5 3l0 -5.5\" /><path d=\"M12 19l5 3\" /><path d=\"M17 16.5l5 -3\" /><path d=\"M12 13.5v-5.5l-5 -3l5 -3l5 3v5.5\" /><path d=\"M7 5.03v5.455\" /><path d=\"M12 8l5 -3\" />", // packages
  "bestel": "<path d=\"M4 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M15 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M17 17h-11v-14h-2\" /><path d=\"M6 5l14 1l-1 7h-13\" />", // shopping-cart
  "draaiboek": "<path d=\"M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-11a1 1 0 0 1 -1 -1v-14a1 1 0 0 1 1 -1m3 0v18\" /><path d=\"M13 8l2 0\" /><path d=\"M13 12l2 0\" />", // notebook
  "controle": "<path d=\"M9.615 20h-2.615a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h8a2 2 0 0 1 2 2v8\" /><path d=\"M14 19l2 2l4 -4\" /><path d=\"M9 8h4\" /><path d=\"M9 12h2\" />", // checklist
  "alletools": "<path d=\"M4 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M14 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M4 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M14 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" />", // layout-grid
  "overzicht": "<path d=\"M13 5h8\" /><path d=\"M13 9h5\" /><path d=\"M13 15h8\" /><path d=\"M13 19h5\" /><path d=\"M3 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M3 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" />", // list-details
  "parkeerverbod": "<path d=\"M8 4h10a2 2 0 0 1 2 2v10m-.582 3.41c-.362 .365 -.864 .59 -1.418 .59h-12a2 2 0 0 1 -2 -2v-12c0 -.554 .225 -1.056 .59 -1.418\" /><path d=\"M9 16v-7m3 -1h1a2 2 0 0 1 1.817 2.836m-2.817 1.164h-3\" /><path d=\"M3 3l18 18\" />", // parking-off
  "afsluiting": "<path d=\"M4 8a1 1 0 0 1 1 -1h14a1 1 0 0 1 1 1v7a1 1 0 0 1 -1 1h-14a1 1 0 0 1 -1 -1l0 -7\" /><path d=\"M7 16v4\" /><path d=\"M7.5 16l9 -9\" /><path d=\"M13.5 16l6.5 -6.5\" /><path d=\"M4 13.5l6.5 -6.5\" /><path d=\"M17 16v4\" /><path d=\"M5 20h4\" /><path d=\"M15 20h4\" /><path d=\"M17 7v-2\" /><path d=\"M7 7v-2\" />", // barrier-block
  "omleiding": "<path d=\"M7 3l0 8.707\" /><path d=\"M11 7l-4 -4l-4 4\" /><path d=\"M17 14l4 -4l-4 -4\" /><path d=\"M7 21a11 11 0 0 1 11 -11h3\" />", // arrow-ramp-right
  "kast": "<path d=\"M3 7a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v2a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-2\" /><path d=\"M15 20h-9a3 3 0 0 1 -3 -3v-2a3 3 0 0 1 3 -3h12\" /><path d=\"M7 8v.01\" /><path d=\"M7 16v.01\" /><path d=\"M20 15l-2 3h3l-2 3\" />", // server-bolt
  "vasteaansluiting": "<path d=\"M19 10l-7 -7l-9 9h2v7a2 2 0 0 0 2 2h7.5\" /><path d=\"M9 21v-6a2 2 0 0 1 2 -2h2c.661 0 1.248 .32 1.612 .815\" /><path d=\"M19 14l-2 4h4l-2 4\" />", // home-bolt
  "uitgang": "<path d=\"M13 12v.01\" /><path d=\"M3 21h18\" /><path d=\"M5 21v-16a2 2 0 0 1 2 -2h7.5m2.5 10.5v7.5\" /><path d=\"M14 7h7m-3 -3l3 3l-3 3\" />", // door-exit
  "brandweer": "<path d=\"M3 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M15 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M7 18h8m4 0h2v-6a5 5 0 0 0 -5 -5h-1l1.5 5h4.5\" /><path d=\"M12 18v-11h3\" /><path d=\"M3 17l0 -5l9 0\" /><path d=\"M3 9l18 -6\" /><path d=\"M6 12l0 -4\" />", // firetruck
  "blusser": "<path d=\"M12 7a4 4 0 0 1 4 4v9a1 1 0 0 1 -1 1h-6a1 1 0 0 1 -1 -1v-9a4 4 0 0 1 4 -4\" /><path d=\"M9 16h6\" /><path d=\"M12 7v-3\" /><path d=\"M16 5l-4 -1l4 -1\" /><path d=\"M12 4h-3a3 3 0 0 0 -3 3\" />", // fire-extinguisher
  "verzamel": "<path d=\"M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0\" /><path d=\"M11.87 21.48a1.992 1.992 0 0 1 -1.283 -.58l-4.244 -4.243a8 8 0 1 1 13.355 -3.474\" /><path d=\"M15 19l2 2l4 -4\" />", // map-pin-check
  "beachvlag": "<path d=\"M5 14h14l-4.5 -4.5l4.5 -4.5h-14v16\" />", // flag-3
  "frame": "<path d=\"M4 7l16 0\" /><path d=\"M4 17l16 0\" /><path d=\"M7 4l0 16\" /><path d=\"M17 4l0 16\" />", // frame
  "darm": "<path d=\"M3 7c3 -2 6 -2 9 0s6 2 9 0\" /><path d=\"M3 17c3 -2 6 -2 9 0s6 2 9 0\" /><path d=\"M3 12c3 -2 6 -2 9 0s6 2 9 0\" />", // ripple
  "verdeler": "<path d=\"M21 17h-8l-3.5 -5h-6.5\" /><path d=\"M21 7h-8l-3.495 5\" /><path d=\"M18 10l3 -3l-3 -3\" /><path d=\"M18 20l3 -3l-3 -3\" />", // arrows-split
  "kabel": "<path d=\"M7 12l5 5l-1.5 1.5a3.536 3.536 0 1 1 -5 -5l1.5 -1.5\" /><path d=\"M17 12l-5 -5l1.5 -1.5a3.536 3.536 0 1 1 5 5l-1.5 1.5\" /><path d=\"M3 21l2.5 -2.5\" /><path d=\"M18.5 5.5l2.5 -2.5\" /><path d=\"M10 11l-2 2\" /><path d=\"M13 14l-2 2\" />", // plug-connected
  "oppervlakte": "<path d=\"M19.875 8c.621 0 1.125 .512 1.125 1.143v5.714c0 .631 -.504 1.143 -1.125 1.143h-15.875a1 1 0 0 1 -1 -1v-5.857c0 -.631 .504 -1.143 1.125 -1.143h15.75\" /><path d=\"M9 8v2\" /><path d=\"M6 8v3\" /><path d=\"M12 8v3\" /><path d=\"M18 8v3\" /><path d=\"M15 8v2\" />", // ruler-3
  "maatlijn": "<path d=\"M17 3l4 4l-14 14l-4 -4l14 -14\" /><path d=\"M16 7l-1.5 -1.5\" /><path d=\"M13 10l-1.5 -1.5\" /><path d=\"M10 13l-1.5 -1.5\" /><path d=\"M7 16l-1.5 -1.5\" />", // ruler-2
  "route": "<path d=\"M3 19a2 2 0 1 0 4 0a2 2 0 0 0 -4 0\" /><path d=\"M19 7a2 2 0 1 0 0 -4a2 2 0 0 0 0 4\" /><path d=\"M11 19h5.5a3.5 3.5 0 0 0 0 -7h-8a3.5 3.5 0 0 1 0 -7h4.5\" />", // route
  "notitie": "<path d=\"M13 20l7 -7\" /><path d=\"M13 20v-6a1 1 0 0 1 1 -1h6v-7a2 2 0 0 0 -2 -2h-12a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7\" />", // note
  "concept": "<path d=\"M6 17.6l-2 -1.1v-2.5\" /><path d=\"M4 10v-2.5l2 -1.1\" /><path d=\"M10 4.1l2 -1.1l2 1.1\" /><path d=\"M18 6.4l2 1.1v2.5\" /><path d=\"M20 14v2.5l-2 1.12\" /><path d=\"M14 19.9l-2 1.1l-2 -1.1\" /><path d=\"M12 12l2 -1.1\" /><path d=\"M18 8.6l2 -1.1\" /><path d=\"M12 12l0 2.5\" /><path d=\"M12 18.5l0 2.5\" /><path d=\"M12 12l-2 -1.12\" /><path d=\"M6 8.6l-2 -1.1\" />", // cube-3d-sphere
  "chevronrechts": "<path d=\"M9 6l6 6l-6 6\" />", // chevron-right
  "sluit": "<path d=\"M18 6l-12 12\" /><path d=\"M6 6l12 12\" />", // x
  "hulp": "<path d=\"M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0\" /><path d=\"M12 17l0 .01\" /><path d=\"M12 13.5a1.5 1.5 0 0 1 1 -1.5a2.6 2.6 0 1 0 -3 -4\" />", // help
  "min": "<path d=\"M5 12l14 0\" />", // minus
  "chevronomlaag": "<path d=\"M6 9l6 6l6 -6\" />", // chevron-down
  "chevronomhoog": "<path d=\"M6 15l6 -6l6 6\" />", // chevron-up
  "breedte": "<path d=\"M7 8l-4 4l4 4\" /><path d=\"M17 8l4 4l-4 4\" /><path d=\"M3 12l18 0\" />", // arrows-horizontal
  "hoogte": "<path d=\"M8 7l4 -4l4 4\" /><path d=\"M8 17l4 4l4 -4\" /><path d=\"M12 3l0 18\" />", // arrows-vertical
  "pijlschuin": "<path d=\"M17 7l-10 10\" /><path d=\"M8 7l9 0l0 9\" />", // arrow-up-right
  "richt": "<path d=\"M11.5 12a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0\" fill=\"currentColor\" /><path d=\"M5 12a7 7 0 1 0 14 0a7 7 0 1 0 -14 0\" /><path d=\"M12 3l0 2\" /><path d=\"M3 12l2 0\" /><path d=\"M12 19l0 2\" /><path d=\"M19 12l2 0\" />", // focus-2
  "herstel": "<path d=\"M20 11a8.1 8.1 0 0 0 -15.5 -2m-.5 -4v4h4\" /><path d=\"M4 13a8.1 8.1 0 0 0 15.5 2m.5 4v-4h-4\" />", // refresh
  "helling": "<path d=\"M3 17l6 -6l4 4l8 -8\" /><path d=\"M14 7l7 0l0 7\" />", // trending-up
  "trap": "<path d=\"M22 5h-5v5h-5v5h-5v5h-5\" />", // stairs
  "trapop": "<path d=\"M22 6h-5v5h-5v5h-5v5h-5\" /><path d=\"M6 10v-7\" /><path d=\"M3 6l3 -3l3 3\" />", // stairs-up
  "trapblok": "<path d=\"M22 21h-5v-5h-5v-5h-5v-5h-5\" /><path d=\"M18 3v7\" /><path d=\"M15 7l3 3l3 -3\" />", // stairs-down
  "tribune": "<path d=\"M4 12a8 2 0 1 0 16 0a8 2 0 1 0 -16 0\" /><path d=\"M4 12v7c0 .94 2.51 1.785 6 2v-3h4v3c3.435 -.225 6 -1.07 6 -2v-7\" /><path d=\"M15 6h4v-3h-4v7\" /><path d=\"M7 6h4v-3h-4v7\" />", // building-stadium
  "toren": "<path d=\"M5 3h1a1 1 0 0 1 1 1v2h3v-2a1 1 0 0 1 1 -1h2a1 1 0 0 1 1 1v2h3v-2a1 1 0 0 1 1 -1h1a1 1 0 0 1 1 1v4.394a2 2 0 0 1 -.336 1.11l-1.328 1.992a2 2 0 0 0 -.336 1.11v7.394a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1v-7.394a2 2 0 0 0 -.336 -1.11l-1.328 -1.992a2 2 0 0 1 -.336 -1.11v-4.394a1 1 0 0 1 1 -1\" /><path d=\"M10 21v-5a2 2 0 1 1 4 0v5\" />", // tower
  "overspanning": "<path d=\"M6 7h12a2 2 0 0 1 2 2v9a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-2a4 4 0 0 0 -8 0v2a1 1 0 0 1 -1 1h-2a1 1 0 0 1 -1 -1v-9a2 2 0 0 1 2 -2\" />", // building-bridge-2
  "gom": "<path d=\"M19 20h-10.5l-4.21 -4.3a1 1 0 0 1 0 -1.41l10 -10a1 1 0 0 1 1.41 0l5 5a1 1 0 0 1 0 1.41l-9.2 9.3\" /><path d=\"M18 13.3l-6.3 -6.3\" />", // eraser
  "uitroep": "<path d=\"M12 19v.01\" /><path d=\"M12 15v-10\" />", // exclamation-mark
  "pijlomhoog": "<path d=\"M12 5l0 14\" /><path d=\"M18 11l-6 -6\" /><path d=\"M6 11l6 -6\" />", // arrow-up
  "pijllinks": "<path d=\"M5 12l14 0\" /><path d=\"M5 12l6 6\" /><path d=\"M5 12l6 -6\" />", // arrow-left
  "pijlrechts": "<path d=\"M5 12l14 0\" /><path d=\"M13 18l6 -6\" /><path d=\"M13 6l6 6\" />", // arrow-right
  "pijlbeide": "<path d=\"M21 17l-18 0\" /><path d=\"M6 10l-3 -3l3 -3\" /><path d=\"M3 7l18 0\" /><path d=\"M18 20l3 -3l-3 -3\" />", // arrows-left-right
  "spiegelh": "<path d=\"M3 12l18 0\" /><path d=\"M7 16l10 0l-10 5l0 -5\" /><path d=\"M7 8l10 0l-10 -5l0 5\" />", // flip-vertical
  "spiegelv": "<path d=\"M12 3l0 18\" /><path d=\"M16 7l0 10l5 0l-5 -10\" /><path d=\"M8 7l0 10l-5 0l5 -10\" />", // flip-horizontal
  "binnen": "<path d=\"M4 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M14 5a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M4 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" /><path d=\"M14 15a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v4a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1l0 -4\" />", // layout-grid
  "gps": "<path d=\"M9 12a3 3 0 1 0 6 0a3 3 0 1 0 -6 0\" /><path d=\"M4 12a8 8 0 1 0 16 0a8 8 0 1 0 -16 0\" /><path d=\"M12 2l0 2\" /><path d=\"M12 20l0 2\" /><path d=\"M20 12l2 0\" /><path d=\"M2 12l2 0\" />", // current-location
  "map": "<path d=\"M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2\" />", // folder
  "bordes": "<path d=\"M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-10\" />", // rectangle
  "vloer": "<path d=\"M3 12l9 -4.5l9 4.5l-9 4.5z\"/><path d=\"M3 12v2.5l9 4.5l9 -4.5v-2.5\"/><path d=\"M7.5 9.75l9 4.5\"/><path d=\"M16.5 9.75l-9 4.5\"/>", // eigen: dekplaat
  "vorm-recht": "<path d=\"M5 5h14v14h-14z\"/>", // eigen
  "vorm-schuin-2": "<path d=\"M5 5l14 14h-14z\"/>", // eigen
  "vorm-schuin-3": "<path d=\"M19 5v14h-14z\"/>", // eigen
  "vorm-schuin-0": "<path d=\"M5 5h14v14z\"/>", // eigen
  "vorm-schuin-1": "<path d=\"M5 5h14l-14 14z\"/>", // eigen
  // Bouwers en tenttypes: eigen tekeningen naar het echte materiaal (12-12-2026).
  "bouw-unit": "<path d=\"M3 6h18v13h-18z\" /><path d=\"M3 8.5h18\" /><path d=\"M6 19v-7.5h4v7.5\" /><path d=\"M13 11.5h5.5v4h-5.5z\" /><path d=\"M5 19v2\" /><path d=\"M19 19v2\" />",
  "bouw-wand": "<path d=\"M3 4h18v14h-18z\" /><path d=\"M9 4v14\" /><path d=\"M15 4v14\" /><path d=\"M3 14.5l4 -4l3.5 3.5l3 -2.5l7.5 5\" /><path d=\"M17.5 7.5v.01\" /><path d=\"M5 18v2.5\" /><path d=\"M19 18v2.5\" /><path d=\"M3 20.5h4\" /><path d=\"M17 20.5h4\" />",
  "bouw-truss": "<path d=\"M2 3h4v4h-4z\" /><path d=\"M18 3h4v4h-4z\" /><path d=\"M6 3h12\" /><path d=\"M6 7h12\" /><path d=\"M6 7l2 -4l2 4l2 -4l2 4l2 -4l2 4\" /><path d=\"M2 7v14\" /><path d=\"M6 7v14\" /><path d=\"M18 7v14\" /><path d=\"M22 7v14\" /><path d=\"M2 11.5l4 3l-4 3\" /><path d=\"M22 11.5l-4 3l4 3\" /><path d=\"M1 21h6\" /><path d=\"M17 21h6\" />",
  "bouw-cad": "<path d=\"M4 20v-16l16 16z\" /><path d=\"M8 16v-4.5l4.5 4.5z\" /><path d=\"M4 8h1.5\" /><path d=\"M4 11h1.5\" /><path d=\"M4 14h1.5\" /><path d=\"M4 17h1.5\" />",
  "bouw-stelling": "<path d=\"M5 2v19\" /><path d=\"M19 2v19\" /><path d=\"M5 5h14\" /><path d=\"M5 8h14\" /><path d=\"M3.5 12h17\" /><path d=\"M5 21l14 -9\" /><path d=\"M5 17h14\" /><path d=\"M3 21h4\" /><path d=\"M17 21h4\" />",
  "tent-kader": "<path d=\"M2 20v-7l4.5 -3l4.5 3v7z\" /><path d=\"M6.5 10l10.5 -4l4.5 3v8l-10.5 3\" /><path d=\"M11 13l10.5 -4\" /><path d=\"M11.75 8l4.5 3v7.5\" />",
  "tent-boog": "<path d=\"M2 20v-5.5a4.5 4.5 0 0 1 9 0v5.5z\" /><path d=\"M6.5 10l10.5 -4c2.5 0 4.5 2 4.5 4.5v6.5l-10.5 3\" /><path d=\"M11.75 8c2.5 0 4.5 2 4.5 4.5v6\" />",
  "tent-pagode": "<path d=\"M12 4v-2\" /><path d=\"M3 13c4 -.5 7.5 -3.5 9 -9c1.5 5.5 5 8.5 9 9\" /><path d=\"M3 13v2.5h18v-2.5\" /><path d=\"M4.5 15.5v5.5\" /><path d=\"M19.5 15.5v5.5\" />",
  "tent-vouw": "<path d=\"M3 11l9 -6l9 6\" /><path d=\"M3 11v2.5h18v-2.5\" /><path d=\"M4.5 13.5v7.5\" /><path d=\"M19.5 13.5v7.5\" /><path d=\"M4.5 13.5l15 4.5\" /><path d=\"M19.5 13.5l-15 4.5\" />",
  "tent-stretch": "<path d=\"M2 19c3 -4 5 -9 7 -15c2 5 5 6 8 5c2 1 4 5 5 9\" /><path d=\"M2 19c5 -3 15 -3.5 20 -1\" /><path d=\"M9 4v16\" /><path d=\"M17 9v11\" />",
  "tent-sail": "<path d=\"M2 14c3 -1 4.5 -4 5.5 -9c1.5 4 2.5 5.5 4.5 5.5s3 -1.5 4.5 -5.5c1 5 2.5 8 5.5 9\" /><path d=\"M2 14c2 1.5 4.6 1.5 6.7 0c2 1.5 4.6 1.5 6.6 0c2 1.5 4.7 1.5 6.7 0\" /><path d=\"M2 14v6.5\" /><path d=\"M22 14v6.5\" /><path d=\"M7.5 5v-2.5l2 1\" /><path d=\"M16.5 5v-2.5l2 1\" />",
  // Eigen tekeningen in de stijl van Tabler (12-12-2026).
  "stekkerdoos": "<path d=\"M4 6h16a1 1 0 0 1 1 1v6a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-6a1 1 0 0 1 1 -1z\" /><path d=\"M7.5 10m-1.25 0a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0\" /><path d=\"M12 10m-1.25 0a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0\" /><path d=\"M16.5 10m-1.25 0a1.25 1.25 0 1 0 2.5 0a1.25 1.25 0 1 0 -2.5 0\" /><path d=\"M12 14v3a2 2 0 0 0 2 2h7\" />",
  "generator": "<path d=\"M4 8h16a1 1 0 0 1 1 1v8a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1v-8a1 1 0 0 1 1 -1z\" /><path d=\"M6 18v3\" /><path d=\"M18 18v3\" /><path d=\"M15 8v-4h3.5\" /><path d=\"M12.5 10l-2.5 3h4l-2.5 3\" /><path d=\"M6 11v4\" />",
  "kabelgoot": "<path d=\"M1.5 18h21\" /><path d=\"M3 18l4 -8h10l4 8\" /><path d=\"M8.5 10v4h3v-4\" /><path d=\"M12.5 10v4h3v-4\" />",
  "heras": "<path d=\"M4 3v17\" /><path d=\"M20 3v17\" /><path d=\"M2 20h4\" /><path d=\"M18 20h4\" /><path d=\"M4 5h16\" /><path d=\"M4 17h16\" /><path d=\"M7 8h10v6h-10z\" /><path d=\"M9.5 11h5\" />",
  "totem": "<path d=\"M9 3h6v16h-6z\" /><path d=\"M6 21h12\" /><path d=\"M12 19v2\" /><path d=\"M11.5 7h1\" /><path d=\"M11.5 10h1\" />",
  "truss": "<path d=\"M2 6h20\" /><path d=\"M2 18h20\" /><path d=\"M3 18l3 -12l3 12l3 -12l3 12l3 -12l3 12\" />",
  "drape": "<path d=\"M3 5h18\" /><path d=\"M4 3v18\" /><path d=\"M20 3v18\" /><path d=\"M8 5v12\" /><path d=\"M12 5v12\" /><path d=\"M16 5v12\" /><path d=\"M4 17c1.3 1.6 2.7 1.6 4 0c1.3 1.6 2.7 1.6 4 0c1.3 1.6 2.7 1.6 4 0c1.3 1.6 2.7 1.6 4 0\" />",
  "camerastelling": "<path d=\"M6 21v-10\" /><path d=\"M18 21v-10\" /><path d=\"M4 11h16\" /><path d=\"M6 21l12 -10\" /><path d=\"M6 11l12 10\" /><path d=\"M8 3h6v4.5h-6z\" /><path d=\"M14 4.6l3 -1.6v4.5l-3 -1.6\" /><path d=\"M11 7.5v3.5\" />",
  "kabelcam": "<path d=\"M3 4v17\" /><path d=\"M21 4v17\" /><path d=\"M3 6c6 2.5 12 2.5 18 0\" /><path d=\"M11 8v3\" /><path d=\"M8 11h6v5h-6z\" /><path d=\"M14 12.7l3 -1.7v5l-3 -1.7\" />",
  "kraan": "<path d=\"M3.5 16.5l14 -8.5\" /><path d=\"M2 15h3.5v4h-3.5z\" /><path d=\"M17.5 8v1.5\" /><path d=\"M15.5 9.5h4v4h-4z\" /><path d=\"M19.5 11l2.5 -1.5v4l-2.5 -1.5\" /><path d=\"M9.5 13v5\" /><path d=\"M6 21l3.5 -3l3.5 3\" />",
  "kabelweg": "<path d=\"M5 18m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M19 6m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0\" /><path d=\"M7 18h3a3 3 0 0 0 3 -3v-6a3 3 0 0 1 3 -3h1\" stroke-dasharray=\"2 3\" />",
};

export function Icoon({ naam, maat = 20, vol = false }) {
  return <svg width={maat} height={maat} viewBox="0 0 24 24" fill={vol ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" style={{ verticalAlign: '-0.15em' }} dangerouslySetInnerHTML={{ __html: PADEN[naam] || '' }} />;
}

// Alle namen in de bibliotheek (voor een iconenkiezer).
export const ICOON_NAMEN = Object.keys(PADEN);
