<?php
function getConfig($key = null) {
    static $config = null;
    if ($config === null) {
        $file = __DIR__ . '/../config/config.php';
        $config = is_file($file) ? require $file : [];
    }
    if ($key === null) {
        return $config;
    }
    return $config[$key] ?? null;
}

function getDB($forceFresh = false, $maxRetries = 5) {
    throw new RuntimeException('This standalone tool does not use the dashboard database.');
}