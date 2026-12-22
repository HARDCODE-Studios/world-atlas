<?php
/**
 * World Atlas Object Info & Wikimedia Photo Endpoint
 * Fetches & caches (7 days) a real photograph + Wikipedia summary for any
 * continent, country, city, ocean/sea, river, lake, mountain, or volcano.
 */
header('Content-Type: application/json; charset=utf-8');

$kind = strtolower(preg_replace('/[^a-z]/', '', (string) ($_GET['kind'] ?? 'country')));
$name = trim(preg_replace('/[\x00-\x1F]/', '', (string) ($_GET['name'] ?? '')));
$ctx  = trim(preg_replace('/[\x00-\x1F]/', '', (string) ($_GET['ctx'] ?? '')));
if (function_exists('mb_substr')) {
    $name = mb_substr($name, 0, 120);
    $ctx  = mb_substr($ctx, 0, 80);
} else {
    $name = substr($name, 0, 120);
    $ctx  = substr($ctx, 0, 80);
}

if ($name === '') {
    http_response_code(400);
    echo '{"error":"missing name"}';
    exit;
}

$cacheDir = dirname(__DIR__) . '/data/world/cache';
if (!is_dir($cacheDir)) {
    @mkdir($cacheDir, 0775, true);
}
$cacheKey = hash('sha256', strtolower($kind . '|' . $name . '|' . $ctx));
$cacheFile = $cacheDir . '/' . $cacheKey . '.json';
$ttl = 7 * 86400;

if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < $ttl && filesize($cacheFile) > 20) {
    header('Cache-Control: public, max-age=3600');
    readfile($cacheFile);
    exit;
}

$wiki = world_wikipedia_lookup($name, $kind, $ctx);
$image = '';
$imageFull = '';
$commonsUrl = '';
$credit = '';

// For countries, prefer a real landscape/landmark photo from the article media-list
// over the lead thumbnail (which is usually the flag SVG/PNG already shown separately)
if ($wiki && !empty($wiki['title'])) {
    if ($kind !== 'country' && world_image_ok($wiki['image'] ?? '', $kind)) {
        $image = $wiki['image'];
        $imageFull = $wiki['imageFull'] ?: $image;
        $commonsUrl = $wiki['page'] ?? '';
        $credit = 'Wikipedia / Wikimedia';
    }
    if ($image === '') {
        $media = world_wiki_media_photo($wiki['title'], $kind, $name);
        if ($media) {
            $image = $media['image'];
            $imageFull = $media['imageFull'] ?: $image;
            $commonsUrl = $media['page'];
            $credit = $media['credit'];
        }
    }
}

if ($image === '') {
    $commons = world_commons_image($name, $kind);
    if ($commons) {
        $image = $commons['image'];
        $imageFull = $commons['imageFull'] ?: $image;
        $commonsUrl = $commons['page'];
        $credit = $commons['credit'];
    }
}

if ($imageFull === '') {
    $imageFull = $image;
}

$payload = [
    'name' => $wiki['title'] ?? $name,
    'summary' => $wiki['extract'] ?? '',
    'image' => $image,
    'imageFull' => $imageFull,
    'credit' => $credit,
    'wikiUrl' => $wiki['page'] ?? '',
    'commonsUrl' => $commonsUrl,
];

$json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
@file_put_contents($cacheFile, $json);
header('Cache-Control: public, max-age=3600');
echo $json;

// -----------------------------------------------------------------------------

function world_http($url, $timeout = 10)
{
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => $timeout,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_FOLLOWLOCATION => true,
        CURLOPT_HTTPHEADER => [
            'Accept: application/json',
            'User-Agent: SolEarthDashboard/1.0 (world-atlas; educational)',
        ],
    ]);
    $body = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    return [$code, is_string($body) ? $body : ''];
}

function world_wikipedia_lookup($name, $kind, $ctx = '')
{
    $candidates = [];
    if ($kind === 'city' && $ctx !== '') {
        $candidates[] = $name . ', ' . $ctx;
        $candidates[] = $name;
    } elseif ($kind === 'river') {
        $candidates[] = str_ends_with(strtolower($name), 'river') ? $name : ($name . ' River');
        $candidates[] = $name;
    } elseif ($kind === 'country') {
        $candidates[] = $name;
        $candidates[] = $name . ' (country)';
    } else {
        $candidates[] = $name;
    }

    $seen = [];
    foreach ($candidates as $title) {
        $k = strtolower($title);
        if (isset($seen[$k]) || $title === '') continue;
        $seen[$k] = true;
        $res = world_wiki_summary($title);
        if ($res) return $res;
    }

    $hint = match ($kind) {
        'country' => ' country',
        'city' => ' city ' . $ctx,
        'river' => ' river',
        'lake' => ' lake',
        'mountain' => ' mountain',
        'volcano' => ' volcano',
        'ocean' => ' ocean sea',
        default => '',
    };
    $url = 'https://en.wikipedia.org/w/api.php?' . http_build_query([
        'action' => 'query',
        'list' => 'search',
        'srsearch' => trim($name . $hint),
        'srlimit' => 3,
        'srnamespace' => 0,
        'format' => 'json',
    ]);
    [$code, $raw] = world_http($url, 10);
    $hits = json_decode($raw, true)['query']['search'] ?? null;
    if ($code === 200 && is_array($hits)) {
        foreach ($hits as $hit) {
            $t = (string) ($hit['title'] ?? '');
            if ($t === '') continue;
            $res = world_wiki_summary($t);
            if ($res) return $res;
        }
    }
    return null;
}

function world_wiki_summary($title)
{
    $url = 'https://en.wikipedia.org/api/rest_v1/page/summary/' . rawurlencode(str_replace(' ', '_', $title));
    [$code, $raw] = world_http($url, 10);
    $data = json_decode($raw, true);
    if ($code !== 200 || !is_array($data) || ($data['type'] ?? '') === 'disambiguation') {
        return null;
    }
    $extract = trim((string) ($data['extract'] ?? ''));
    if ($extract === '') return null;

    if (strlen($extract) > 420) {
        $cut = substr($extract, 0, 420);
        $stop = strrpos($cut, '. ');
        $extract = $stop > 160 ? substr($cut, 0, $stop + 1) : rtrim($cut) . '...';
    }

    $thumb = (string) ($data['thumbnail']['source'] ?? '');
    $orig = (string) ($data['originalimage']['source'] ?? '');
    return [
        'title' => (string) ($data['title'] ?? $title),
        'extract' => $extract,
        'image' => $thumb,
        'imageFull' => $orig !== '' ? $orig : $thumb,
        'page' => (string) ($data['content_urls']['desktop']['page'] ?? ''),
    ];
}

function world_image_ok($url, $kind)
{
    if (!is_string($url) || $url === '') return false;
    if (preg_match('/\.(svg|gif|tiff?)(\?|$)/i', $url)) return false;
    if (preg_match('/(flag_of|coat_of_arms|emblem_of|seal_of|orthographic|locator|location_map|relief_map|topo_map|topographic|physical_map|political_map|map_of|blank_map|_sat\.|satellite_image|satellite_map|logo|icon|symbol|chart|graph|diagram|portrait|signature)/i', $url)) {
        return false;
    }
    return (bool) preg_match('/\.(jpe?g|png|webp)(\?|$)/i', $url);
}

function world_wiki_media_photo($wikiTitle, $kind, $objName = '')
{
    $url = 'https://en.wikipedia.org/api/rest_v1/page/media-list/' . rawurlencode(str_replace(' ', '_', $wikiTitle));
    [$code, $raw] = world_http($url, 10);
    $items = json_decode($raw, true)['items'] ?? null;
    if ($code !== 200 || !is_array($items)) return null;

    $best = null;
    $bestScore = -999;
    foreach ($items as $item) {
        if (($item['type'] ?? '') !== 'image') continue;
        $title = (string) ($item['title'] ?? '');
        $captionRaw = trim(strip_tags((string) ($item['caption']['text'] ?? '')));
        $combined = $title . ' ' . $captionRaw;

        if ($title === '' || preg_match('/\.(svg|gif|tiff?)(\?|$)/i', $title)) continue;
        if (preg_match('/(flag_of|flag\.|coat_of_arms|emblem|seal_of|orthographic|locator|location_map|relief_map|topo|map_of|_map|blank_map|_sat\.|satellite_image|satellite_map|administrative|provinces_of|regions_of|states_of|districts_of|logo|icon|symbol|chart|graph|diagram|population|gdp|climate|koppen|portrait|president|prime_minister|king_|queen_|monarch|emperor|statue|bust|stamp|coin|banknote|passport|signature)/i', $combined)) {
            continue;
        }

        $srcset = $item['srcset'] ?? [];
        $src = '';
        $srcFull = '';
        if (is_array($srcset) && count($srcset) > 0) {
            $src = (string) ($srcset[0]['src'] ?? '');
            $srcFull = (string) ($srcset[count($srcset) - 1]['src'] ?? $src);
        }
        if ($src === '') continue;
        if (str_starts_with($src, '//')) $src = 'https:' . $src;
        if (str_starts_with($srcFull, '//')) $srcFull = 'https:' . $srcFull;
        if (!str_starts_with($src, 'https://upload.wikimedia.org/') && !str_starts_with($src, 'https://thumb.wikimedia.org/')) continue;
        if (!preg_match('/\.(jpe?g|png|webp)(\?|$)/i', $src)) continue;

        $score = 2;
        if (preg_match('/\.jpe?g(\?|$)/i', $src)) $score += 3;
        if (preg_match('/\.png(\?|$)/i', $src)) $score -= 3;
        if (preg_match('/\b(skyline|panorama|landscape|mountain|volcano|crater|eruption|river|lake|coast|bay|harbour|harbor|city|capital|bridge|park|aerial|falls|waterfall|valley|canyon|glacier|summit|beach|cathedral|palace|temple|view)\b/i', $combined)) {
            $score += 6;
        }
        if ($kind === 'ocean' && preg_match('/\b(satellite|nasa|landsat|iss|ocean|sea)\b/i', $combined)) {
            $score += 4;
        }
        if ($kind !== 'ocean' && preg_match('/\b(satellite|nasa|landsat|cutout)\b/i', $combined)) {
            $score -= 5;
        }
        if ($objName !== '' && stripos($combined, $objName) !== false) {
            $score += 2;
        }
        if (preg_match('/\b(18\d\d|17\d\d|16\d\d|painting|engraving|drawing|manuscript|war|battle|soldier|troops|parliament|flag|map)\b/i', $combined)) {
            $score -= 5;
        }
        if ($score > $bestScore) {
            $bestScore = $score;
            $cap = strlen($captionRaw) > 95 ? substr($captionRaw, 0, 92) . '...' : $captionRaw;
            $best = [
                'image' => $src,
                'imageFull' => $srcFull,
                'page' => 'https://commons.wikimedia.org/wiki/' . rawurlencode(str_replace(' ', '_', $title)),
                'credit' => $cap !== '' ? $cap . ' · Wikimedia' : 'Wikimedia Commons',
            ];
        }
    }
    return $bestScore >= 1 ? $best : null;
}

function world_commons_image($name, $kind)
{
    $hint = match ($kind) {
        'country' => 'landscape OR skyline',
        'city' => 'skyline OR view',
        'mountain' => 'mountain OR peak',
        'volcano' => 'volcano OR crater',
        'river' => 'river',
        'lake' => 'lake',
        'ocean' => 'ocean OR sea OR satellite',
        default => '',
    };
    $url = 'https://commons.wikimedia.org/w/api.php?' . http_build_query([
        'action' => 'query',
        'format' => 'json',
        'generator' => 'search',
        'gsrnamespace' => 6,
        'gsrlimit' => 8,
        'gsrsearch' => trim('intitle:"' . $name . '" ' . $hint),
        'prop' => 'imageinfo',
        'iiprop' => 'url|mime|extmetadata',
        'iiurlwidth' => 500,
    ]);
    [$code, $raw] = world_http($url, 10);
    $pages = json_decode($raw, true)['query']['pages'] ?? null;
    if ($code !== 200 || !is_array($pages)) return null;

    foreach ($pages as $page) {
        $title = (string) ($page['title'] ?? '');
        if (!world_image_ok($title, $kind)) continue;
        $info = $page['imageinfo'][0] ?? null;
        $thumb = is_array($info) ? (string) ($info['thumburl'] ?? '') : '';
        $mime = is_array($info) ? (string) ($info['mime'] ?? '') : '';
        if (!$thumb || !in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) continue;
        return [
            'image' => $thumb,
            'imageFull' => (string) ($info['url'] ?? $thumb),
            'page' => 'https://commons.wikimedia.org/wiki/' . rawurlencode(str_replace(' ', '_', $title)),
            'credit' => 'Wikimedia Commons',
        ];
    }
    return null;
}
