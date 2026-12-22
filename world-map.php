<?php
header('Cache-Control: no-cache, no-store, must-revalidate');
require_once __DIR__ . '/includes/functions.php';
require_once __DIR__ . '/includes/seo.php';
$rawAppName = (string)(getConfig('app_name') ?? 'Sol-Earth Dashboard');
$appName = htmlspecialchars($rawAppName, ENT_QUOTES, 'UTF-8');
$styleVer = @filemtime(__DIR__ . '/assets/css/style.css') ?: time();
$cssVer = @filemtime(__DIR__ . '/assets/css/world-map.css') ?: time();
$jsVer = @filemtime(__DIR__ . '/assets/js/components/world-map.mjs') ?: time();
?>
<!DOCTYPE html>
<html lang="en" data-theme="dark">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <?php renderSeoHead([
        'title' => 'Interactive 2D & 3D World Atlas & Geography Quiz | ' . $rawAppName,
        'description' => 'Interactive 3D globe and 2D world map featuring countries, flags, capitals, nationalities, languages, cities, oceans, rivers, peaks, volcanoes, and quizzes.',
        'keywords' => 'world atlas, 3D interactive globe, 2D world map, countries and flags, capitals quiz, geography quiz, world rivers, mountains, volcanoes, nationalities and languages',
        'path' => 'index.php',
        'image' => 'assets/images/seo/og-world-atlas.png',
        'image_alt' => 'Interactive 2D and 3D World Atlas on ' . $rawAppName,
        'schema_type' => 'WebApplication',
        'application_category' => 'EducationalApplication',
        'features' => [
            'Switchable 3D interactive globe and 2D flat world map',
            'Countries, flags, capitals, nationalities, languages, and bordering states',
            'Toggleable layers for cities, oceans, rivers, lakes, mountains, and volcanoes',
            'Interactive geography quiz modes with live scoring',
            'Wikimedia photo and fact inspector for locations worldwide',
        ],
        'breadcrumbs' => [
            ['name' => $rawAppName, 'path' => ''],
            ['name' => 'World Atlas', 'path' => 'index.php'],
        ],
    ]); ?>
    <script>
        (function () {
            try { document.documentElement.dataset.theme = localStorage.getItem('theme') || 'dark'; } catch (e) {}
        })();
    </script>

    <link rel="stylesheet" href="assets/vendor/bootstrap/bootstrap.min.css?v=5.3.0">
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
    <link rel="stylesheet" href="assets/css/style.css?v=<?php echo $styleVer; ?>">
    <link rel="stylesheet" href="assets/css/world-map.css?v=<?php echo $cssVer; ?>">
</head>
<body class="wm-page">
    <header class="header">
        <div class="container-fluid">
            <div class="row align-items-center">
                <div class="col-6 col-md-5">
                    <h1 class="mb-0 d-flex align-items-center gap-2">
                        <a href="index.php" style="color: inherit; text-decoration: none; display: flex; align-items: center; gap: 0.5rem;">
                            <img src="assets/images/Geophysics Dashboard Logo.png" alt="<?= $appName ?> Logo" height="22">
                            <span>World Atlas</span>
                        </a>
                    </h1>
                </div>
                <div class="col-6 col-md-7 text-end">
                    <div class="d-flex align-items-center justify-content-end gap-1 flex-nowrap navbar-buttons">
                        <button type="button" id="theme-toggle" class="btn btn-sm btn-outline-secondary" title="Toggle Dark/Light Theme" aria-label="Toggle Theme">
                            <i class="fas fa-moon" id="theme-icon"></i>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    </header>

    <div id="wm-toast" class="wm-toast" role="status" aria-live="polite"></div>

    <main class="wm-stage" id="wm-stage">
        <canvas id="wm-canvas" class="wm-canvas" aria-label="Interactive 2D and 3D Earth geography map"></canvas>

        <!-- Top Overlay HUD -->
        <div class="wm-top-bar">
            <div class="wm-top-left">
                <div class="wm-readout" id="wm-readout">
                    <span class="wm-hover-dot" id="wm-hover-dot"></span>
                    <strong id="wm-hover-name">Earth</strong>
                    <span class="wm-hover-kind" id="wm-hover-kind" hidden></span>
                    <span class="wm-readout-sep" id="wm-coords-sep" hidden></span>
                    <span id="wm-coords-val" hidden></span>
                </div>
            </div>

            <div class="wm-top-right">
                <button type="button" class="wm-btn is-active" id="wm-mode-3d" aria-pressed="true" title="3D Interactive Globe">
                    <i class="fas fa-globe" aria-hidden="true"></i><span>3D</span>
                </button>
                <button type="button" class="wm-btn" id="wm-mode-2d" aria-pressed="false" title="2D Flat World Map">
                    <i class="fas fa-map" aria-hidden="true"></i><span>2D</span>
                </button>
                <span class="wm-sep-v"></span>
                <button type="button" class="wm-btn wm-btn-icon" id="wm-btn-search" title="Search countries, cities, nationalities, languages, rivers, mountains" aria-label="Search atlas">
                    <i class="fas fa-search" aria-hidden="true"></i>
                </button>
                <button type="button" class="wm-btn wm-btn-icon" id="wm-btn-reset" title="Reset view" aria-label="Reset view">
                    <i class="fas fa-compress-arrows-alt" aria-hidden="true"></i>
                </button>
                <button type="button" class="wm-btn wm-btn-icon" id="wm-btn-fs" title="Fullscreen" aria-label="Fullscreen" aria-pressed="false">
                    <i class="fas fa-expand" aria-hidden="true"></i>
                </button>
            </div>
        </div>

        <!-- Compact Right Zoom Strip -->
        <div class="wm-zoom-col">
            <button type="button" class="wm-btn wm-btn-icon" id="wm-zoom-in" title="Zoom In" aria-label="Zoom in"><i class="fas fa-plus"></i></button>
            <div class="wm-zoom-badge" id="wm-zoom-val">1.0x</div>
            <button type="button" class="wm-btn wm-btn-icon" id="wm-zoom-out" title="Zoom Out" aria-label="Zoom out"><i class="fas fa-minus"></i></button>
        </div>

        <!-- Popover: Map Layers -->
        <section class="wm-popover" id="wm-pop-layers" aria-label="Map layer toggles" hidden>
            <div class="wm-pop-head">
                <h3><i class="fas fa-layer-group me-1" aria-hidden="true"></i> Map Layers</h3>
                <button type="button" class="wm-mini-btn" data-close-pop aria-label="Close"><i class="fas fa-times"></i></button>
            </div>
            <div class="wm-pop-body">
                <div class="wm-layers-grid" id="wm-layers-grid" role="group" aria-label="Geography overlays">
                    <button type="button" class="wm-layer-btn is-on" data-layer="countryLabels" aria-pressed="true"><span class="wm-swatch"></span>Country Names</button>
                    <button type="button" class="wm-layer-btn is-on" data-layer="continentLabels" aria-pressed="true"><span class="wm-swatch"></span>Continents</button>
                    <button type="button" class="wm-layer-btn is-on" data-layer="cities" aria-pressed="true"><span class="wm-swatch"></span>Cities</button>
                    <button type="button" class="wm-layer-btn" data-layer="capitalsOnly" aria-pressed="false"><span class="wm-swatch"></span>Capitals Only</button>
                    <button type="button" class="wm-layer-btn is-on" data-layer="oceans" aria-pressed="true"><span class="wm-swatch"></span>Oceans &amp; Seas</button>
                    <button type="button" class="wm-layer-btn is-on" data-layer="rivers" aria-pressed="true"><span class="wm-swatch"></span>Rivers</button>
                    <button type="button" class="wm-layer-btn is-on" data-layer="lakes" aria-pressed="true"><span class="wm-swatch"></span>Lakes</button>
                    <button type="button" class="wm-layer-btn is-on" data-layer="mountains" aria-pressed="true"><span class="wm-swatch"></span>Mountains</button>
                    <button type="button" class="wm-layer-btn is-on" data-layer="volcanoes" aria-pressed="true"><span class="wm-swatch"></span>Volcanoes</button>
                    <button type="button" class="wm-layer-btn is-on" data-layer="grid" aria-pressed="true"><span class="wm-swatch"></span>Lat / Lon Grid</button>
                </div>
            </div>
        </section>

        <!-- Popover: Color & Display Style -->
        <section class="wm-popover" id="wm-pop-style" aria-label="Map colour and display settings" hidden>
            <div class="wm-pop-head">
                <h3><i class="fas fa-sliders-h me-1" aria-hidden="true"></i> Map Style &amp; Regions</h3>
                <button type="button" class="wm-mini-btn" data-close-pop aria-label="Close"><i class="fas fa-times"></i></button>
            </div>
            <div class="wm-pop-body">
                <div class="wm-style-row">
                    <span class="wm-style-label">Country Fill</span>
                    <div class="wm-seg-group" id="wm-color-mode" role="group" aria-label="Country colour scheme">
                        <button type="button" class="wm-seg-btn is-active" data-cmode="continent">Continents</button>
                        <button type="button" class="wm-seg-btn" data-cmode="population">Population</button>
                        <button type="button" class="wm-seg-btn" data-cmode="uniform">Minimal</button>
                    </div>
                </div>
                <div class="wm-style-row">
                    <span class="wm-style-label">Jump to Region</span>
                    <div class="wm-region-chips" id="wm-region-jump">
                        <button type="button" class="wm-mini-btn" data-lat="2" data-lon="20" data-z="2.1">Africa</button>
                        <button type="button" class="wm-mini-btn" data-lat="51" data-lon="14" data-z="3.2">Europe</button>
                        <button type="button" class="wm-mini-btn" data-lat="34" data-lon="96" data-z="2.0">Asia</button>
                        <button type="button" class="wm-mini-btn" data-lat="42" data-lon="-98" data-z="2.2">N. America</button>
                        <button type="button" class="wm-mini-btn" data-lat="-16" data-lon="-60" data-z="2.3">S. America</button>
                        <button type="button" class="wm-mini-btn" data-lat="-23" data-lon="138" data-z="2.5">Oceania</button>
                    </div>
                </div>
                <div class="wm-legend-row" id="wm-legend-row"></div>
            </div>
        </section>

        <!-- Learn / Quiz Panel (Ultra-clean mastery board) -->
        <section id="wm-quiz-panel" class="wm-quiz-panel" aria-label="World geography learning quiz" hidden>
            <div class="wm-quiz-head">
                <div class="wm-quiz-modes" role="tablist" aria-label="Quiz mode">
                    <button type="button" class="wm-quiz-tab is-active" data-qmode="find" role="tab" aria-selected="true">
                        <i class="fas fa-search-location" aria-hidden="true"></i> Find
                    </button>
                    <button type="button" class="wm-quiz-tab" data-qmode="identify" role="tab" aria-selected="false">
                        <i class="fas fa-list-ul" aria-hidden="true"></i> Identify
                    </button>
                </div>
                <div class="wm-quiz-meta">
                    <span class="wm-quiz-score" id="wm-quiz-score" title="Mastered in current board">0/0</span>
                    <button type="button" class="wm-mini-btn" id="wm-quiz-reset" title="Reset board progress" aria-label="Reset board progress"><i class="fas fa-undo" aria-hidden="true"></i></button>
                    <button type="button" class="wm-mini-btn" id="wm-quiz-close" aria-label="Exit learn mode"><i class="fas fa-times"></i></button>
                </div>
            </div>

            <div class="wm-quiz-filters">
                <select id="wm-quiz-cat" class="wm-select" aria-label="Quiz topic">
                    <option value="countries">Countries</option>
                    <option value="flags">Flags</option>
                    <option value="nationalities">Nationalities</option>
                    <option value="cities">Capitals &amp; Cities</option>
                    <option value="oceans">Continents &amp; Oceans</option>
                    <option value="water">Rivers &amp; Lakes</option>
                    <option value="terrain">Mountains &amp; Volcanoes</option>
                </select>
                <select id="wm-quiz-region" class="wm-select" aria-label="Region filter">
                    <option value="all">Whole World</option>
                    <option value="Africa">Africa</option>
                    <option value="Europe">Europe</option>
                    <option value="Asia">Asia</option>
                    <option value="North America">North America</option>
                    <option value="South America">South America</option>
                    <option value="Oceania">Oceania</option>
                </select>
            </div>

            <div class="wm-quiz-body">
                <div class="wm-quiz-prompt-row" id="wm-quiz-prompt-row">
                    <div class="wm-quiz-prompt-left">
                        <img id="wm-quiz-flag" class="wm-quiz-flag" alt="Country flag" hidden>
                        <div class="wm-quiz-prompt-text">
                            <strong class="wm-quiz-target" id="wm-quiz-target" hidden></strong>
                            <span class="wm-quiz-sub" id="wm-quiz-sub" hidden></span>
                        </div>
                    </div>
                    <div class="wm-quiz-btns">
                        <button type="button" class="wm-mini-btn" id="wm-quiz-hint" title="Hint or reveal"><i class="fas fa-lightbulb" aria-hidden="true"></i> Hint</button>
                        <button type="button" class="wm-mini-btn" id="wm-quiz-inspect" hidden title="Open full facts and photo"><i class="fas fa-info-circle" aria-hidden="true"></i></button>
                        <button type="button" class="wm-btn wm-btn-primary wm-quiz-next" id="wm-quiz-next">Next <i class="fas fa-arrow-right" aria-hidden="true"></i></button>
                    </div>
                </div>

                <div class="wm-quiz-choices" id="wm-quiz-choices" hidden role="group" aria-label="Multiple choice answers"></div>
                <p class="wm-quiz-feedback" id="wm-quiz-feedback" aria-live="polite" hidden></p>
            </div>
        </section>

        <!-- Slim Bottom Dock (1-click map focus presets + borderless controls) -->
        <nav class="wm-bar" id="wm-bar" aria-label="World map controls">
            <div class="wm-preset-strip" id="wm-preset-strip" role="group" aria-label="Map focus preset">
                <button type="button" class="wm-preset-btn is-active" data-preset="all" title="Balanced world atlas">All</button>
                <button type="button" class="wm-preset-btn" data-preset="political" title="Countries, borders, capitals and cities">Political</button>
                <button type="button" class="wm-preset-btn" data-preset="water" title="Oceans, seas, major rivers and lakes">Water</button>
                <button type="button" class="wm-preset-btn" data-preset="terrain" title="Mountains, ranges and volcanoes">Terrain</button>
            </div>
            <div class="wm-bar-actions">
                <button type="button" class="wm-bar-btn" id="wm-btn-pop-layers" data-pop="layers" aria-expanded="false" aria-label="Map layers">
                    <i class="fas fa-layer-group" aria-hidden="true"></i><span>Layers</span>
                </button>
                <button type="button" class="wm-bar-btn" id="wm-btn-pop-style" data-pop="style" aria-expanded="false" aria-label="Map style">
                    <i class="fas fa-sliders-h" aria-hidden="true"></i><span>Style</span>
                </button>
                <button type="button" class="wm-bar-btn" id="wm-btn-learn" aria-pressed="false" title="Practice geography with Find & Identify quiz modes">
                    <i class="fas fa-graduation-cap" aria-hidden="true"></i><span>Learn</span>
                </button>
            </div>
        </nav>

        <!-- Search Drawer (Left) -->
        <aside id="wm-search-drawer" class="wm-drawer wm-drawer-left" aria-hidden="true" aria-label="Search world atlas">
            <div class="wm-drawer-head">
                <h2><i class="fas fa-search me-2" style="color: #e29f2d;"></i>Explore Earth</h2>
                <button type="button" class="wm-mini-btn" id="wm-search-close" aria-label="Close search"><i class="fas fa-times"></i></button>
            </div>
            <div class="wm-drawer-body">
                <input type="search" id="wm-search-input" class="wm-input" placeholder="Search country, city, language, river, peak..." autocomplete="off">
                <div class="wm-tabs" id="wm-search-tabs" role="tablist">
                    <button type="button" class="wm-tab-btn is-active" data-filter="all">All</button>
                    <button type="button" class="wm-tab-btn" data-filter="countries">Countries</button>
                    <button type="button" class="wm-tab-btn" data-filter="cities">Cities</button>
                    <button type="button" class="wm-tab-btn" data-filter="oceans">Oceans</button>
                    <button type="button" class="wm-tab-btn" data-filter="water">Rivers &amp; Lakes</button>
                    <button type="button" class="wm-tab-btn" data-filter="terrain">Peaks &amp; Volcanoes</button>
                    <button type="button" class="wm-tab-btn" data-filter="continents">Continents</button>
                </div>
                <div id="wm-search-results" class="wm-list" role="listbox"></div>
            </div>
        </aside>

        <!-- Object Inspector Drawer (Right) -->
        <aside id="wm-inspector" class="wm-drawer wm-drawer-right" aria-hidden="true" aria-label="Selected geography item">
            <div class="wm-drawer-head">
                <div class="wm-insp-head-left">
                    <img id="wm-insp-flag" class="wm-insp-flag" alt="" hidden>
                    <h2 id="wm-insp-title">Location</h2>
                </div>
                <button type="button" class="wm-mini-btn" id="wm-insp-close" aria-label="Close details"><i class="fas fa-times"></i></button>
            </div>
            <div class="wm-drawer-body">
                <div class="wm-insp-meta-row">
                    <span id="wm-insp-sub" class="wm-insp-sub"></span>
                    <span id="wm-insp-badge" class="wm-insp-badge"></span>
                </div>

                <div class="wm-photo-block" id="wm-insp-photo-block">
                    <p id="wm-insp-photo-status" class="wm-photo-status">Loading Wikimedia photo...</p>
                    <img id="wm-insp-img" class="wm-insp-img" alt="" title="Click to enlarge" hidden>
                    <p id="wm-insp-credit" class="wm-photo-credit" hidden></p>
                </div>

                <dl id="wm-insp-facts" class="wm-fact-grid"></dl>

                <p id="wm-insp-blurb" class="wm-tip-text" hidden></p>

                <div id="wm-insp-cities-wrap" hidden>
                    <div class="wm-section-label">Key Cities</div>
                    <div class="wm-tag-list" id="wm-insp-cities"></div>
                </div>

                <div id="wm-insp-borders-wrap" hidden>
                    <div class="wm-section-label">Bordering Countries</div>
                    <div class="wm-tag-list" id="wm-insp-borders"></div>
                </div>

                <div id="wm-insp-links" class="wm-links-row" hidden></div>
            </div>
        </aside>

        <!-- Fullscreen Image Lightbox -->
        <div id="wm-lightbox" class="wm-lightbox" hidden role="dialog" aria-modal="true" aria-label="Location photo preview">
            <button type="button" class="wm-mini-btn wm-lightbox-close" id="wm-lightbox-close" aria-label="Close image">
                <i class="fas fa-times" aria-hidden="true"></i> Close
            </button>
            <img id="wm-lightbox-img" class="wm-lightbox-img" alt="">
            <p id="wm-lightbox-caption" class="wm-lightbox-caption"></p>
        </div>
        <noscript><p style="padding: 1rem; color: #e2e8f0;">Enable JavaScript to explore the interactive 2D and 3D World Atlas with countries, flags, capitals, nationalities, languages, cities, oceans, rivers, lakes, mountains, volcanoes, and geography quiz modes.</p></noscript>
    </main>

    <script>
        (function () {
            var btn = document.getElementById('theme-toggle');
            var icon = document.getElementById('theme-icon');
            function syncIcon() {
                var t = document.documentElement.getAttribute('data-theme') || 'dark';
                icon.className = t === 'light' ? 'fas fa-sun' : 'fas fa-moon';
            }
            syncIcon();
            if (btn) {
                btn.addEventListener('click', function () {
                    var cur = document.documentElement.getAttribute('data-theme') || 'dark';
                    var next = cur === 'light' ? 'dark' : 'light';
                    document.documentElement.setAttribute('data-theme', next);
                    try { localStorage.setItem('theme', next); } catch (e) {}
                    syncIcon();
                });
            }
        })();
    </script>
    <script type="module" src="assets/js/components/world-map.mjs?v=<?php echo $jsVer; ?>"></script>
</body>
</html>
