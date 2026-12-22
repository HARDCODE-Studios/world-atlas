<?php
/**
 * Centralized SEO, Open Graph, Twitter Card, Favicon, and JSON-LD Schema helper.
 */

if (!function_exists('seoBaseUrl')) {
    function seoBaseUrl(): string
    {
        $configured = function_exists('getConfig') ? (string)(getConfig('site_url') ?? '') : '';
        $base = $configured !== '' ? $configured : 'https://www.hardcode-studios.com/sol-earth-dashboard';
        return rtrim($base, '/');
    }
}

if (!function_exists('seoUrl')) {
    function seoUrl(string $path = ''): string
    {
        $base = seoBaseUrl();
        $clean = ltrim($path, '/');
        if ($clean === '' || $clean === 'index.php') {
            return $base . '/';
        }
        return $base . '/' . $clean;
    }
}

if (!function_exists('seoEscape')) {
    function seoEscape(string $value): string
    {
        return htmlspecialchars($value, ENT_QUOTES, 'UTF-8');
    }
}

if (!function_exists('renderSeoHead')) {
    function renderSeoHead(array $options = []): void
    {
        $siteName = function_exists('getConfig') ? (string)(getConfig('app_name') ?? 'Sol-Earth Dashboard') : 'Sol-Earth Dashboard';
        $orgName = function_exists('getConfig') ? (string)(getConfig('organization_name') ?? 'Hardcode Studios') : 'Hardcode Studios';
        $orgUrl = function_exists('getConfig') ? (string)(getConfig('organization_url') ?? 'https://www.hardcode-studios.com') : 'https://www.hardcode-studios.com';

        $baseUrl = seoBaseUrl();
        $homeUrl = seoUrl('');

        $title = (string)($options['title'] ?? $siteName);
        $description = (string)($options['description'] ?? 'Real-time space weather, solar flare, SOHO and HMI solar imagery, USGS earthquake tracking, and interactive astronomy and Earth tools.');
        $path = (string)($options['path'] ?? '');
        $canonical = seoUrl($path);
        $keywords = trim((string)($options['keywords'] ?? ''));
        $robots = (string)($options['robots'] ?? 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1');
        $ogType = (string)($options['og_type'] ?? 'website');
        $imageRel = ltrim((string)($options['image'] ?? 'assets/images/seo/og-default.png'), '/');
        $imageUrl = $baseUrl . '/' . $imageRel;
        $imageAlt = (string)($options['image_alt'] ?? $title);
        $imageWidth = (int)($options['image_width'] ?? 1200);
        $imageHeight = (int)($options['image_height'] ?? 630);
        $themeColor = (string)($options['theme_color'] ?? '#102339');

        echo '<title>' . seoEscape($title) . "</title>\n";
        echo '    <meta name="description" content="' . seoEscape($description) . "\">\n";
        if ($keywords !== '') {
            echo '    <meta name="keywords" content="' . seoEscape($keywords) . "\">\n";
        }
        echo '    <meta name="author" content="' . seoEscape($orgName) . "\">\n";
        echo '    <meta name="robots" content="' . seoEscape($robots) . "\">\n";
        echo '    <meta name="theme-color" content="' . seoEscape($themeColor) . "\">\n";
        echo '    <link rel="canonical" href="' . seoEscape($canonical) . "\">\n";

        // Favicons and PWA Manifest
        echo "    <link rel=\"icon\" type=\"image/x-icon\" href=\"favicon.ico\">\n";
        echo "    <link rel=\"icon\" type=\"image/png\" sizes=\"32x32\" href=\"assets/images/logo-32x32.png\">\n";
        echo "    <link rel=\"icon\" type=\"image/png\" sizes=\"16x16\" href=\"assets/images/logo-16x16.png\">\n";
        echo "    <link rel=\"apple-touch-icon\" sizes=\"180x180\" href=\"assets/images/apple-touch-icon.png\">\n";
        echo "    <link rel=\"manifest\" href=\"site.webmanifest\">\n";

        // Open Graph
        echo '    <meta property="og:type" content="' . seoEscape($ogType) . "\">\n";
        echo '    <meta property="og:site_name" content="' . seoEscape($siteName) . "\">\n";
        echo "    <meta property=\"og:locale\" content=\"en_US\">\n";
        echo '    <meta property="og:title" content="' . seoEscape($title) . "\">\n";
        echo '    <meta property="og:description" content="' . seoEscape($description) . "\">\n";
        echo '    <meta property="og:url" content="' . seoEscape($canonical) . "\">\n";
        echo '    <meta property="og:image" content="' . seoEscape($imageUrl) . "\">\n";
        echo '    <meta property="og:image:secure_url" content="' . seoEscape($imageUrl) . "\">\n";
        echo "    <meta property=\"og:image:type\" content=\"image/png\">\n";
        echo '    <meta property="og:image:width" content="' . $imageWidth . "\">\n";
        echo '    <meta property="og:image:height" content="' . $imageHeight . "\">\n";
        echo '    <meta property="og:image:alt" content="' . seoEscape($imageAlt) . "\">\n";

        // Twitter Card
        echo "    <meta name=\"twitter:card\" content=\"summary_large_image\">\n";
        echo '    <meta name="twitter:title" content="' . seoEscape($title) . "\">\n";
        echo '    <meta name="twitter:description" content="' . seoEscape($description) . "\">\n";
        echo '    <meta name="twitter:image" content="' . seoEscape($imageUrl) . "\">\n";
        echo '    <meta name="twitter:image:alt" content="' . seoEscape($imageAlt) . "\">\n";

        // Structured Data (JSON-LD)
        $isNoindex = stripos($robots, 'noindex') !== false;
        if (!$isNoindex) {
            $orgId = $homeUrl . '#organization';
            $siteId = $homeUrl . '#website';
            $pageId = $canonical . '#webpage';

            $graph = [
                [
                    '@type' => 'Organization',
                    '@id' => $orgId,
                    'name' => $orgName,
                    'url' => $orgUrl,
                    'logo' => [
                        '@type' => 'ImageObject',
                        'url' => $baseUrl . '/assets/images/icon-512.png',
                        'width' => 512,
                        'height' => 512,
                    ],
                ],
                [
                    '@type' => 'WebSite',
                    '@id' => $siteId,
                    'url' => $homeUrl,
                    'name' => $siteName,
                    'description' => 'Real-time space weather, solar imagery, USGS earthquake tracking, and interactive astronomy and Earth tools.',
                    'publisher' => ['@id' => $orgId],
                    'inLanguage' => 'en',
                ],
            ];

            $schemaType = (string)($options['schema_type'] ?? 'WebPage');
            $pageNode = [
                '@type' => $schemaType,
                '@id' => $pageId,
                'url' => $canonical,
                'name' => $title,
                'description' => $description,
                'inLanguage' => 'en',
                'isPartOf' => ['@id' => $siteId],
                'publisher' => ['@id' => $orgId],
                'primaryImageOfPage' => [
                    '@type' => 'ImageObject',
                    'url' => $imageUrl,
                    'width' => $imageWidth,
                    'height' => $imageHeight,
                ],
            ];

            if ($schemaType === 'WebApplication') {
                $pageNode['applicationCategory'] = (string)($options['application_category'] ?? 'ScienceApplication');
                $pageNode['operatingSystem'] = 'Any (Web Browser)';
                $pageNode['browserRequirements'] = 'Requires JavaScript and HTML5';
                $pageNode['image'] = $imageUrl;
                $pageNode['author'] = ['@id' => $orgId];
                $pageNode['offers'] = [
                    '@type' => 'Offer',
                    'price' => '0',
                    'priceCurrency' => 'USD',
                ];
                if (!empty($options['features']) && is_array($options['features'])) {
                    $pageNode['featureList'] = array_values($options['features']);
                }
            }

            if (!empty($options['breadcrumbs']) && is_array($options['breadcrumbs'])) {
                $breadcrumbId = $canonical . '#breadcrumb';
                $items = [];
                $pos = 1;
                foreach ($options['breadcrumbs'] as $crumb) {
                    $items[] = [
                        '@type' => 'ListItem',
                        'position' => $pos++,
                        'name' => (string)$crumb['name'],
                        'item' => seoUrl((string)($crumb['path'] ?? '')),
                    ];
                }
                $pageNode['breadcrumb'] = ['@id' => $breadcrumbId];
                $graph[] = [
                    '@type' => 'BreadcrumbList',
                    '@id' => $breadcrumbId,
                    'itemListElement' => $items,
                ];
            }

            if (!empty($options['item_list']) && is_array($options['item_list'])) {
                $listId = $canonical . '#itemlist';
                $listItems = [];
                $pos = 1;
                foreach ($options['item_list'] as $entry) {
                    $listItems[] = [
                        '@type' => 'ListItem',
                        'position' => $pos++,
                        'name' => (string)$entry['name'],
                        'url' => seoUrl((string)($entry['path'] ?? '')),
                        'description' => (string)($entry['description'] ?? ''),
                    ];
                }
                $pageNode['mainEntity'] = ['@id' => $listId];
                $graph[] = [
                    '@type' => 'ItemList',
                    '@id' => $listId,
                    'name' => $title,
                    'numberOfItems' => count($listItems),
                    'itemListElement' => $listItems,
                ];
            }

            if (!empty($options['faqs']) && is_array($options['faqs'])) {
                $faqId = $canonical . '#faq';
                $faqEntities = [];
                foreach ($options['faqs'] as $faq) {
                    if (empty($faq['q']) || empty($faq['a'])) {
                        continue;
                    }
                    $faqEntities[] = [
                        '@type' => 'Question',
                        'name' => (string)$faq['q'],
                        'acceptedAnswer' => [
                            '@type' => 'Answer',
                            'text' => (string)$faq['a'],
                        ],
                    ];
                }
                if ($faqEntities) {
                    $graph[] = [
                        '@type' => 'FAQPage',
                        '@id' => $faqId,
                        'url' => $canonical,
                        'mainEntity' => $faqEntities,
                    ];
                }
            }

            $graph[] = $pageNode;

            $jsonLd = json_encode(
                [
                    '@context' => 'https://schema.org',
                    '@graph' => $graph,
                ],
                JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP
            );

            if ($jsonLd !== false) {
                echo '    <script type="application/ld+json">' . $jsonLd . "</script>\n";
            }
        }
    }
}
