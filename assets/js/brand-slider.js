/**
 * Brand page product slider.
 *
 * The brand archive (patterns/woo-brand-archive.php) renders the brand's
 * products as an ordinary WooCommerce Product Collection — a list, one item per
 * product, each item the editable "Brand Product Slide" template part. This
 * script turns that list into a one-product-at-a-time slider:
 *
 * - previous / next arrows, swipe, and arrow-key navigation, looping endlessly
 *   in both directions;
 * - a strip of product thumbnails, built from each slide's own product image,
 *   in the "Product Thumbnails" group that follows the slider;
 * - products that are not on screen are made inert, so their links and Add to
 *   Cart buttons are out of the tab order and hidden from assistive tech;
 * - a `#product-{ID}` hash selects that product on load and scrolls the
 *   slider into view. Every product page redirects here with one
 *   (inc/brand-page.php), so a product clicked anywhere opens on its slide;
 * - the page's "Continue to Shop" button is hidden while the product on screen
 *   is not sold online (its slide carries the KWV Enhancements plugin's
 *   "Product Not Available Online" note in place of Add to Cart).
 *
 * Each slide carries its product's awards (the plugin's kwv/brand-awards
 * block, under Product Detail). The awards of the product on screen are also
 * copied into the Brand Links column (`.kwv-brand-links__awards`); the
 * stylesheet shows that copy on desktop and the slide's own copy below it.
 * An awards row becomes a slider of its own, with arrows, when it has more
 * awards than fit in a row.
 *
 * Swiper (full bundle, from the Carousel Block plugin) is a declared dependency;
 * without it, or without JavaScript, the products stay a stacked list. Markup
 * is only decorated — never moved — so WooCommerce's own Add to Cart behaviour
 * on each product keeps working untouched.
 */
( function () {
	'use strict';

	var i18n = window.kwvBrandSlider || {};
	var reducedMotion = window.matchMedia( '(prefers-reduced-motion: reduce)' );

	// The plugin's note on a product that is not sold online.
	var UNAVAILABLE = '.kwv-brand-slide__unavailable';

	// More awards than this become a slider.
	var AWARDS_PER_ROW = 6;

	// Each product's awards markup as the plugin rendered it, keyed by the
	// `post-{ID}` class WooCommerce puts on the slide. Read before any awards
	// row is turned into a slider, so the copy starts from clean markup.
	var awardsByProduct = {};

	var CHEVRON =
		'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 48" width="24" height="48" fill="none" aria-hidden="true" focusable="false">' +
		'<path d="M20 4 4 24l16 20" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

	/**
	 * Build a previous/next button.
	 *
	 * @param {string} direction 'prev' or 'next'.
	 * @param {string} label     Accessible name.
	 * @param {string} [base]    BEM class of the arrow.
	 * @return {HTMLButtonElement} The button.
	 */
	function arrow( direction, label, base ) {
		var block = base || 'kwv-brand-slider__arrow';
		var button = document.createElement( 'button' );
		button.type = 'button';
		button.className = block + ' ' + block + '--' + direction;
		button.setAttribute( 'aria-label', label );
		button.innerHTML = CHEVRON;
		return button;
	}

	/**
	 * The product name shown on a slide.
	 *
	 * @param {Element} slide A product list item.
	 * @return {string} The name, or an empty string.
	 */
	function productName( slide ) {
		var title = slide.querySelector( '.wp-block-post-title' );
		return title ? title.textContent.trim() : '';
	}

	/**
	 * Build the thumbnail strip for a set of slides.
	 *
	 * Each thumbnail reuses the slide's product image, so it is whatever image
	 * the slide shows — no second image setting to keep in step.
	 *
	 * @param {Element[]} slides The product list items.
	 * @return {HTMLElement|null} The strip, or null when no slide has an image.
	 */
	function buildThumbs( slides ) {
		var strip = document.createElement( 'div' );
		var wrapper = document.createElement( 'div' );
		var found = false;

		strip.className = 'swiper kwv-brand-slider__thumbs';
		strip.setAttribute( 'role', 'group' );
		strip.setAttribute( 'aria-label', i18n.thumbnails || 'Choose a product' );
		wrapper.className = 'swiper-wrapper';

		slides.forEach( function ( slide ) {
			var source = slide.querySelector( '.kwv-brand-slide__media img, .wc-block-components-product-image img' );
			var name = productName( slide );
			var button = document.createElement( 'button' );

			button.type = 'button';
			button.className = 'swiper-slide kwv-brand-slider__thumb';
			button.setAttribute( 'aria-label', ( i18n.show || 'Show %s' ).replace( '%s', name ) );

			if ( source ) {
				var image = document.createElement( 'img' );
				image.src = source.currentSrc || source.src;
				image.alt = '';
				image.loading = 'lazy';
				image.decoding = 'async';
				button.appendChild( image );
				found = true;
			} else {
				button.textContent = name;
			}

			wrapper.appendChild( button );
		} );

		strip.appendChild( wrapper );

		return found ? strip : null;
	}

	/**
	 * Keep only the visible product reachable by keyboard and assistive tech.
	 *
	 * @param {Object} swiper The main Swiper instance.
	 */
	function syncInert( swiper ) {
		var active = swiper.slides[ swiper.activeIndex ];
		swiper.slides.forEach( function ( slide ) {
			slide.inert = slide !== active;
		} );
	}

	/**
	 * Hide "Continue to Shop" while the product on screen is not sold online.
	 *
	 * Hidden with visibility, not removed, so the page below doesn't jump as
	 * the visitor moves between products.
	 *
	 * @param {Element|undefined} slide The product on screen.
	 */
	function syncShopLink( slide ) {
		var unavailable = !! ( slide && slide.querySelector( UNAVAILABLE ) );

		Array.prototype.forEach.call(
			document.querySelectorAll( '.kwv-continue-shopping' ),
			function ( link ) {
				link.classList.toggle( 'is-unavailable', unavailable );
			}
		);
	}

	/**
	 * Mark the current thumbnail for assistive tech.
	 *
	 * @param {Object}       swiper The main Swiper instance.
	 * @param {Element|null} strip  The thumbnail strip.
	 */
	function syncCurrentThumb( swiper, strip ) {
		if ( ! strip ) {
			return;
		}

		Array.prototype.forEach.call( strip.querySelectorAll( '.kwv-brand-slider__thumb' ), function ( thumb, index ) {
			if ( index === swiper.realIndex ) {
				thumb.setAttribute( 'aria-current', 'true' );
			} else {
				thumb.removeAttribute( 'aria-current' );
			}
		} );
	}

	/**
	 * The `post-{ID}` class of a product slide.
	 *
	 * @param {Element|undefined} slide A product list item.
	 * @return {string} The class, or an empty string.
	 */
	function productKey( slide ) {
		var match = slide
			? /(?:^|\s)(post-\d+)(?:\s|$)/.exec( slide.className )
			: null;
		return match ? match[ 1 ] : '';
	}

	/**
	 * Remember each slide's awards markup.
	 *
	 * @param {Element[]} slides The product list items.
	 */
	function collectAwards( slides ) {
		slides.forEach( function ( slide ) {
			var own = slide.querySelector( '.kwv-brand-awards' );
			var key = productKey( slide );
			if ( own && key ) {
				awardsByProduct[ key ] = own.outerHTML;
			}
		} );
	}

	/**
	 * Show the awards of the product on screen in the Brand Links column.
	 *
	 * The copy is rebuilt from the stored markup (an empty column when the
	 * product has no awards); a long row becomes its own awards slider.
	 *
	 * @param {Element|undefined} slide The product on screen.
	 */
	function syncAwards( slide ) {
		var host = document.querySelector( '.kwv-brand-links__awards' );
		var key = productKey( slide );

		if ( ! host || host.getAttribute( 'data-product' ) === key ) {
			return;
		}

		if ( host.kwvAwardsSwiper ) {
			host.kwvAwardsSwiper.destroy( true, true );
			host.kwvAwardsSwiper = null;
		}

		host.setAttribute( 'data-product', key );
		host.innerHTML = awardsByProduct[ key ] || '';

		if ( host.firstElementChild ) {
			// It is the Brand Links copy now, not the slide's (whose class the
			// stylesheet hides on desktop).
			host.firstElementChild.classList.remove( 'kwv-brand-slide__awards' );
			host.kwvAwardsSwiper = initAwards( host.firstElementChild );
		}
	}

	/**
	 * The slide a `#product-{ID}` hash asks for.
	 *
	 * @param {Element[]} slides The product list items.
	 * @param {string}    hash   `location.hash`.
	 * @return {number} Its index, or -1 when the hash names no slide here.
	 */
	function requestedIndex( slides, hash ) {
		var match = /^#product-(\d+)$/.exec( hash || '' );

		if ( ! match ) {
			return -1;
		}

		for ( var i = 0; i < slides.length; i++ ) {
			// WooCommerce puts `post-{ID}` on every product list item.
			if ( slides[ i ].classList.contains( 'post-' + match[ 1 ] ) ) {
				return i;
			}
		}

		return -1;
	}

	/**
	 * Bring the slider into view under the sticky header.
	 *
	 * Only on a fresh visit: on Back/Forward or reload the browser restores the
	 * visitor's own scroll position instead.
	 *
	 * @param {Element} root The slider.
	 */
	function scrollToSlider( root ) {
		var nav = window.performance && performance.getEntriesByType ? performance.getEntriesByType( 'navigation' )[ 0 ] : null;

		if ( nav && 'navigate' !== nav.type ) {
			return;
		}

		// Start from "Back to Home" above the slider when it is there.
		var section = root.closest( '.wp-block-group' );
		var target = ( section && section.firstElementChild ) || root;
		var header = document.querySelector( '.site-header' );
		var offset = header ? header.getBoundingClientRect().height : 0;
		var top = target.getBoundingClientRect().top + window.scrollY - offset - 16;

		window.scrollTo( { top: Math.max( 0, top ), behavior: 'instant' } );
	}

	/**
	 * Turn one Product Collection into a slider.
	 *
	 * @param {Element} root The `.kwv-brand-slider` Product Collection.
	 */
	function init( root ) {
		var list = root.querySelector( '.wc-block-product-template' );
		var slides = list ? Array.prototype.slice.call( list.children ) : [];
		var thumbs = null;
		var strip = null;

		if ( ! list || ! slides.length ) {
			return;
		}

		var requested = requestedIndex( slides, window.location.hash );

		collectAwards( slides );

		// A single product needs no slider: leave it as it is.
		if ( slides.length < 2 ) {
			root.classList.add( 'kwv-brand-slider--single' );
			syncShopLink( slides[ 0 ] );
			syncAwards( slides[ 0 ] );
			if ( requested > -1 ) {
				scrollToSlider( root );
			}
			return;
		}

		var thumbsHost = document.querySelector( '.kwv-brand-slider-thumbs' );
		var speed = reducedMotion.matches ? 0 : 450;

		root.classList.add( 'swiper' );
		list.classList.add( 'swiper-wrapper' );
		slides.forEach( function ( slide ) {
			slide.classList.add( 'swiper-slide' );

			// WooCommerce wraps an unlinked product image in an inert "#" anchor;
			// keep that dead link out of the tab order.
			var deadLink = slide.querySelector( '.wc-block-components-product-image a[href="#"]' );
			if ( deadLink ) {
				deadLink.setAttribute( 'tabindex', '-1' );
			}
		} );

		var prev = arrow( 'prev', i18n.previous || 'Previous product' );
		var next = arrow( 'next', i18n.next || 'Next product' );
		root.appendChild( prev );
		root.appendChild( next );

		if ( thumbsHost ) {
			strip = buildThumbs( slides );
		}

		if ( strip ) {
			thumbsHost.appendChild( strip );
			thumbs = new window.Swiper( strip, {
				slidesPerView: 'auto',
				spaceBetween: 16,
				freeMode: true,
				centerInsufficientSlides: true,
				watchSlidesProgress: true,
				speed,
				a11y: { enabled: false },
			} );
		}

		var main = new window.Swiper( root, {
			slidesPerView: 1,
			spaceBetween: 32,
			speed,
			// The product named in the URL (a real index; Swiper maps it in loop mode).
			initialSlide: Math.max( 0, requested ),
			autoHeight: true,
			// Endless in both directions. Loop mode needs three or more products
			// (Swiper reorders the slides around the visible one); with exactly two
			// the arrows wrap round instead.
			loop: slides.length > 2,
			// By default a looping Swiper ignores a click while the previous slide
			// is still moving, so quick double-clicks were lost. Let them through.
			loopPreventsSliding: false,
			rewind: slides.length === 2,
			navigation: { prevEl: prev, nextEl: next },
			keyboard: { enabled: true, onlyInViewport: true },
			thumbs: thumbs ? { swiper: thumbs } : undefined,
			a11y: {
				prevSlideMessage: i18n.previous || 'Previous product',
				nextSlideMessage: i18n.next || 'Next product',
				slideLabelMessage: i18n.slide || 'Product {{index}} of {{slidesLength}}',
				// The list keeps its own list/listitem semantics.
				slideRole: 'listitem',
				containerRoleDescriptionMessage: null,
				itemRoleDescriptionMessage: null,
			},
			on: {
				afterInit( swiper ) {
					syncInert( swiper );
					syncCurrentThumb( swiper, strip );
					syncShopLink( swiper.slides[ swiper.activeIndex ] );
					syncAwards( swiper.slides[ swiper.activeIndex ] );
				},
				slideChange( swiper ) {
					syncInert( swiper );
					syncCurrentThumb( swiper, strip );
					syncShopLink( swiper.slides[ swiper.activeIndex ] );
					syncAwards( swiper.slides[ swiper.activeIndex ] );
				},
				// Loop mode moves slides around and shifts activeIndex with them.
				loopFix( swiper ) {
					syncInert( swiper );
				},
			},
		} );

		if ( requested > -1 ) {
			scrollToSlider( root );
		}

		// A `#product-{ID}` link on the page itself changes only the hash.
		window.addEventListener( 'hashchange', function () {
			var index = requestedIndex( slides, window.location.hash );
			if ( index > -1 ) {
				main.slideToLoop( index );
			}
		} );

		// Swiper's thumbnail module only answers pointer taps. A click handler
		// covers the keyboard too (Enter/Space on a focused thumbnail).
		if ( strip ) {
			Array.prototype.forEach.call( strip.querySelectorAll( '.kwv-brand-slider__thumb' ), function ( thumb, index ) {
				thumb.addEventListener( 'click', function () {
					main.slideToLoop( index );
				} );
			} );
		}
	}

	/**
	 * Turn a long awards row into a slider.
	 *
	 * The plugin renders the awards as a wrapping row of images inside the
	 * block's labelled group. With more than fit in one row, the row is moved
	 * into a Swiper viewport between two arrows; each click moves one view's
	 * worth of awards. A short row is left as it is.
	 *
	 * @param {Element} host The `.kwv-brand-awards` block.
	 * @return {Object|null} The awards Swiper, or null for a short row.
	 */
	function initAwards( host ) {
		var row = host.querySelector( ':scope > .wp-block-group' );
		var items = row ? Array.prototype.slice.call( row.children ) : [];

		if ( items.length <= AWARDS_PER_ROW ) {
			return null;
		}

		var viewport = document.createElement( 'div' );
		var prev = arrow(
			'prev',
			i18n.previousAwards || 'Previous awards',
			'kwv-brand-awards__arrow'
		);
		var next = arrow(
			'next',
			i18n.nextAwards || 'Next awards',
			'kwv-brand-awards__arrow'
		);

		viewport.className = 'swiper kwv-brand-awards__viewport';
		host.insertBefore( viewport, row );
		viewport.appendChild( row );
		host.insertBefore( prev, viewport );
		host.appendChild( next );
		host.classList.add( 'kwv-brand-awards--slider' );
		row.classList.add( 'swiper-wrapper' );
		items.forEach( function ( item ) {
			item.classList.add( 'swiper-slide' );
		} );

		return new window.Swiper( viewport, {
			slidesPerView: 'auto',
			slidesPerGroupAuto: true,
			spaceBetween: 8,
			speed: reducedMotion.matches ? 0 : 450,
			watchOverflow: true,
			// A slide's own awards row sits inside the product slider: swiping
			// the awards must not also move the products.
			nested: true,
			navigation: { prevEl: prev, nextEl: next },
			// The block is already a labelled group of labelled images.
			a11y: { enabled: false },
		} );
	}

	/**
	 * Start every brand slider on the page, or stand down without Swiper.
	 */
	function boot() {
		if ( 'function' !== typeof window.Swiper ) {
			// No slider: show the full list again.
			document.documentElement.classList.remove( 'kwv-brand-slider-js' );
			return;
		}

		Array.prototype.forEach.call( document.querySelectorAll( '.kwv-brand-slider' ), init );
		// Each slide's own awards row (the Brand Links copy is set up by
		// syncAwards as the product on screen changes).
		Array.prototype.forEach.call(
			document.querySelectorAll(
				'.kwv-brand-awards:not(.kwv-brand-awards--slider)'
			),
			function ( host ) {
				if ( ! host.closest( '.kwv-brand-links__awards' ) ) {
					initAwards( host );
				}
			}
		);
	}

	if ( 'loading' === document.readyState ) {
		document.addEventListener( 'DOMContentLoaded', boot );
	} else {
		boot();
	}
} )();
