---
name: roots-sage-lando
description: Use when architecting or developing WordPress projects with Roots Sage theme, Acorn (Laravel IoC for WordPress), and Lando local development. Use when setting up service providers, view composers, view components, ACF Composer blocks/fields, or Blade templates in a Sage theme. Use when adding custom services, bindings, or facades to a WordPress project.
---

# Roots Sage + Acorn + Lando

## Overview

Modern WordPress development using Laravel's container and service provider pattern inside a Sage theme, powered by Acorn. Lando provides the local Docker environment with separate Composer/Yarn pipelines for root (WP core) and theme.

## Project Structure

```
project-root/
├── .lando.yml                    # Lando config — recipe: wordpress
├── .env                          # WP_HOME, DB credentials
├── composer.json                 # Root: roots/wordpress, bedrock-style layout
├── wp/                           # WordPress core (managed by Composer)
├── content/
│   └── themes/
│       └── themename/
│           ├── composer.json     # Theme: roots/acorn ^5, log1x/* packages
│           ├── package.json      # Theme: vite, tailwind, etc.
│           ├── vite.config.js
│           ├── app/
│           │   ├── Providers/
│           │   │   └── ThemeServiceProvider.php
│           │   ├── Services/     # Business logic classes
│           │   ├── View/
│           │   │   ├── Composers/  # View composers (auto-discovered)
│           │   │   └── Components/ # Blade components
│           │   ├── Blocks/       # ACF Gutenberg blocks (log1x/acf-composer)
│           │   ├── Fields/       # ACF field groups (log1x/acf-composer)
│           │   ├── setup.php     # Theme support, nav menus, sidebars
│           │   ├── actions.php   # Global add_action calls
│           │   ├── filters.php   # Global add_filter calls
│           │   └── helpers.php   # Global helper functions
│           └── resources/
│               ├── views/        # Blade templates (.blade.php)
│               │   └── components/  # Component views
│               ├── css/
│               ├── js/
│               └── fonts/
```

**Critical:** Two separate `composer.json` files. Root manages WordPress core; theme manages PHP dependencies (Acorn, ACF Composer, etc.). Always `lando theme-composer` for theme packages.

## Lando Setup

```yaml
# .lando.yml
name: myproject
recipe: wordpress
config:
  webroot: ./
  via: nginx
  php: '8.3'
  xdebug: true
  extra_php_extensions: [bcmath, exif, gd, mysqli, zip, imagick, redis]
  config:
    php: ./server/php/php.ini
    vhosts: ./server/www/vhosts.conf
  env_file:
    - .env
services:
  appserver:
    build_as_root:
      - apt-get update && apt-get install -y curl gnupg
      - curl -fsSL https://deb.nodesource.com/setup_23.x | bash -
      - apt-get install -y nodejs && npm install -g yarn@1.22
    build:
      - composer install --no-interaction --optimize-autoloader
    run:
      - ./server/cmd/install-wp.sh
  cache:
    type: redis:6
tooling:
  # Root-level tooling
  yarn:
    service: appserver
  # Theme-scoped tooling (ALWAYS use these for theme work)
  theme-composer:
    service: appserver
    cmd: composer --working-dir=/app/content/themes/themename
  theme-yarn:
    service: appserver
    cmd: yarn --cwd /app/content/themes/themename
  vite:
    service: appserver
    cmd: yarn --cwd /app/content/themes/themename dev
  vite-build:
    service: appserver
    cmd: yarn --cwd /app/content/themes/themename build
  acorn:
    service: appserver
    cmd: wp --path=/app/wp acorn
```

**Note:** `wp ... acorn` uses `--path=/app/wp` because WP core lives in `wp/`, not the webroot.

## Theme composer.json

```json
{
  "autoload": { "psr-4": { "App\\": "app/" } },
  "require": {
    "php": ">=8.3",
    "roots/acorn": "^5.0",
    "log1x/acf-composer": "^3.4",
    "log1x/navi": "^3.1",
    "log1x/poet": "^2.1",
    "log1x/sage-directives": "^2.0",
    "blade-ui-kit/blade-icons": "^1.8"
  },
  "scripts": {
    "post-autoload-dump": ["Roots\\Acorn\\ComposerScripts::postAutoloadDump"]
  }
}
```

## Service Provider

Always extend `SageServiceProvider`, not the base `ServiceProvider`:

```php
namespace App\Providers;

use Roots\Acorn\Sage\SageServiceProvider;

class ThemeServiceProvider extends SageServiceProvider
{
    public function register()
    {
        parent::register();

        // Container bindings — wire dependencies here
        $this->app->singleton(FeaturedContentService::class, function () {
            return new FeaturedContentService(featuredLimit: 3);
        });
    }

    public function boot()
    {
        parent::boot();
        // WordPress hooks that depend on bound services go here
    }
}
```

**Rules:**
- `register()` → bindings, singletons. Call `parent::register()` first.
- `boot()` → hooks, filters that use the container. Call `parent::boot()` first.
- Never put `add_action`/`add_filter` in `register()`.

## CLI Generators — Always Use These First

**Never create class files or view files manually.** Acorn and ACF Composer provide generators that scaffold the correct stub with proper namespace, base class, and paired view automatically.

### Acorn generators (`make:*`)

| Command | Class generated | View generated |
|---|---|---|
| `lando acorn make:component Button` | `app/View/Components/Button.php` | `resources/views/components/button.blade.php` |
| `lando acorn make:component Cards/Button` | `app/View/Components/Cards/Button.php` | `resources/views/components/cards/button.blade.php` |
| `lando acorn make:composer FrontPage` | `app/View/Composers/FrontPage.php` | _(none)_ |
| `lando acorn make:provider MyProvider` | `app/Providers/MyProvider.php` | _(none)_ |
| `lando acorn make:command SyncData` | `app/Console/Commands/SyncData.php` | _(none)_ |

**`make:component` options:**
- `--inline` → renders inline Blade string (no view file created)
- `--view` → creates only the Blade view (anonymous component, no class)
- `--path=custom/path` → override view destination

**`make:composer` options:**
- `--views 'front-page'` → pre-fills the `$views` array in the stub
- ⚠️ `make:composer` does **not** support custom stubs — its stub path is hardcoded

### ACF Composer generators (`acf:*`)

| Command | Class generated | View generated |
|---|---|---|
| `lando acorn acf:block Hero` | `app/Blocks/Hero.php` | `resources/views/blocks/hero.blade.php` |
| `lando acorn acf:block Sections/Hero` | `app/Blocks/Sections/Hero.php` | `resources/views/blocks/sections/hero.blade.php` |
| `lando acorn acf:field PostMeta` | `app/Fields/PostMeta.php` | _(none)_ |
| `lando acorn acf:partial HeroFields` | `app/Fields/Partials/HeroFields.php` | _(none)_ |
| `lando acorn acf:options GlobalSettings` | `app/Options/GlobalSettings.php` | _(none)_ |
| `lando acorn acf:widget NewsletterWidget` | `app/Widgets/NewsletterWidget.php` | `resources/views/widgets/newsletter-widget.blade.php` |

**`acf:block` is interactive** — prompts for description, block category, post types, and which `$supports` flags to enable.

**`acf:block` options:** `--localize` → uses localized name/description stub
**`acf:options` options:** `--full` → includes complete options page configuration
**All `acf:*` options:** `--force` → overwrite existing files

## Custom Stubs (project-specific code templates)

Acorn resolves `basePath` to the **theme directory** (`content/themes/themename/`) via `get_theme_file_path('composer.json')`. Placing stub files there **automatically** overrides the generator defaults — no publish command, no configuration needed.

**Exact stub file locations inside the theme:**

| File | Overrides generator |
|---|---|
| `stubs/acf-composer/block.stub` | `acf:block` — class |
| `stubs/acf-composer/block.localized.stub` | `acf:block --localize` — class |
| `stubs/acf-composer/views/block.stub` | `acf:block` — Blade view |
| `stubs/acf-composer/field.stub` | `acf:field` |
| `stubs/acf-composer/partial.stub` | `acf:partial` |
| `stubs/acf-composer/options.stub` | `acf:options` |
| `stubs/acf-composer/options.full.stub` | `acf:options --full` |
| `stubs/acf-composer/widget.stub` | `acf:widget` — class |
| `stubs/acf-composer/views/widget.stub` | `acf:widget` — Blade view |
| `stubs/view-component.stub` | `make:component` |
| `stubs/provider.stub` | `make:provider` |

**`make:composer` does not support custom stubs** — its path is hardcoded in the package source.

The project already has custom stubs committed at `content/themes/brisatheme/stubs/`. They encode the project's conventions and are picked up automatically — no command needed.

To bootstrap stubs for a new project (starting point from package defaults):
```bash
lando acorn acf:stubs
```

### Subdirectory notation

Pass `Category/Name` to any generator to create nested directories in both the class and view paths. The segment before `/` becomes a subdirectory in both locations.

```bash
lando acorn make:component Cards/ServiceCard
# → app/View/Components/Cards/ServiceCard.php
# → resources/views/components/cards/service-card.blade.php

lando acorn acf:block Sections/Hero
# → app/Blocks/Sections/Hero.php
# → resources/views/blocks/sections/hero.blade.php
```

## View Composers

Generated with `lando acorn make:composer FrontPage`. Auto-discovered by Acorn — no manual registration.

```php
namespace App\View\Composers;

use Roots\Acorn\View\Composer;

class FrontPage extends Composer
{
    protected static $views = ['front-page'];

    public function __construct(
        protected FeaturedContentService $service
    ) {}

    public function with(): array
    {
        return [
            'featuredPosts' => $this->service->getFeatured(),
            'hasPosts'      => $this->service->count() > 0,
        ];
    }
}
```

**Use `'*'`** in `$views` for global data (e.g., site name, nav menus).

## View Components (Blade Components)

Generated with `lando acorn make:component Name` — creates the class AND view together.

```php
namespace App\View\Components;

use Illuminate\View\Component;
use Illuminate\Contracts\View\View;

class ArticlesSection extends Component
{
    public string $sectionTitle;

    public function __construct(string $postType = 'post', string $sectionTitle = '')
    {
        $postObject = get_post_type_object($postType);
        $this->sectionTitle = $sectionTitle ?: $postObject->labels->name;
    }

    public function render(): View
    {
        return view('components.articles-section');
    }
}
```

Usage in Blade: `<x-articles-section post-type="news" />`

## ACF Composer Blocks (Gutenberg)

Generated with `lando acorn acf:block Hero` — creates class AND view. The stub uses public properties for `$name`, `$description`, `$category`:

```php
namespace App\Blocks;

use Log1x\AcfComposer\Block;
use Log1x\AcfComposer\Builder;

class Hero extends Block
{
    public $name = 'Hero';
    public $description = 'A beautiful hero block.';
    public $category = 'theme';
    public $mode = 'preview';
    public $supports = ['anchor' => true, 'jsx' => true];
    public $styles = ['light', 'dark'];
    public $example = ['title' => 'Preview Title'];

    public function with(): array
    {
        return [
            'title' => get_field('title') ?: $this->example['title'],
        ];
    }

    public function fields(): array
    {
        $fields = Builder::make('hero');
        $fields->addText('title', ['label' => 'Title', 'required' => 1]);
        return $fields->build();
    }

    public function assets(array $block): void
    {
        wp_enqueue_style('hero', \Vite::asset('resources/css/blocks/hero.css'), [], null, 'all');
    }
}
```

## ACF Field Groups (standalone, not block-attached)

Generated with `lando acorn acf:field PostMeta`. Use `acf:partial` for reusable field group partials shared between multiple classes.

```php
namespace App\Fields;

use Log1x\AcfComposer\Builder;
use Log1x\AcfComposer\Field;

class PostMetaFields extends Field
{
    public function fields(): array
    {
        $fields = Builder::make('post_meta_fields');
        $fields->setLocation('post_type', '==', 'post');
        $fields->addText('subtitle', ['label' => 'Subtitle']);
        return $fields->build();
    }
}
```

## Vite / Asset Integration

```php
// In PHP (setup.php, actions.php, block assets)
use Illuminate\Support\Facades\Vite;

Vite::asset('resources/css/app.css');   // Returns URL
Vite::content('resources/css/editor.css'); // Returns file contents
Vite::isRunningHot();                   // True when dev server running
```

```blade
{{-- In Blade templates --}}
@vite(['resources/css/app.css', 'resources/js/app.js'])
```

## Registering Custom Post Types & Taxonomies

Use `log1x/poet` — never raw `register_post_type()` or `register_taxonomy()` calls.

Add CPTs/taxonomies to `config/poet.php`:

```php
// config/poet.php
return [
    'post' => [
        'newsletter_subscriber' => [
            'menu_icon' => 'dashicons-email-alt',
            'supports' => ['title'],
            'has_archive' => false,
            'public' => false,
            'show_in_rest' => true,
            'labels' => [
                'name' => __('Subscribers', 'themename'),
                'singular_name' => __('Subscriber', 'themename'),
            ],
        ],
    ],
    'taxonomy' => [
        'case_category' => [
            'objects' => ['success_case'],
            'labels' => [
                'name' => __('Categories', 'themename'),
            ],
        ],
    ],
];
```

## Common Lando Commands

| Command | Purpose |
|---|---|
| `lando start` | Start environment |
| `lando acorn view:clear` | Clear compiled Blade cache |
| `lando acorn optimize` | Cache config/routes |
| `lando acorn optimize:clear` | Clear all caches |
| `lando acorn route:list` | List registered routes |
| `lando acorn acf:sync` | Sync ACF field groups from code to DB |
| `lando theme-composer require vendor/pkg` | Add theme PHP package |
| `lando theme-yarn add pkg` | Add theme JS package |
| `lando vite` | Start HMR dev server |
| `lando vite-build` | Build production assets |
| `lando pint` | Fix PHP code style |

## Common Mistakes

| Mistake | Correct approach |
|---|---|
| Extending `ServiceProvider` directly | Extend `SageServiceProvider` |
| Putting hooks in `register()` | Hooks go in `boot()` |
| `composer require` at project root for theme packages | `lando theme-composer require` |
| `wp acorn` without `--path=/app/wp` | Always specify WP path in Lando |
| Using raw `acf_add_local_field_group()` | Use `Log1x\AcfComposer\Builder` |
| Blade components in `Composers/` | Components → `View/Components/`, composers → `View/Composers/` |
| Global PHP files for business logic | Create a `Services/` class, bind in provider |
| `add_action` in `setup.php` for complex logic | Use service providers and the container |
| Raw `register_post_type()` in `actions.php` | Use `log1x/poet` → `config/poet.php` |
| Raw `register_taxonomy()` | Use `log1x/poet` → `config/poet.php` |
| Creating component/block/field PHP files manually | Use `lando acorn make:component`, `acf:block`, `acf:field` generators |
| Creating view files by hand for components/blocks | The `make:component` and `acf:block` generators create both class + view |
