/**
 * assets/js/brand-slider.js — brand page product slider.
 *
 * The suite skips itself on a branch that doesn't have the file.
 *
 * Swiper is a recording fake: it keeps the options each instance was built
 * with and lets the test fire the `on` callbacks, so the script's own wiring
 * (loop/rewind thresholds, thumbs, a11y strings, inert, aria-current) is what
 * gets asserted. Swiper's own sliding is the vendor's concern.
 */
import { existsSync } from 'node:fs';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
	deferReady,
	fixture,
	loadScript,
	mediaQuery,
	render,
} from '../helpers/load.js';

const SCRIPT = 'assets/js/brand-slider.js';
const PRESENT = existsSync( `${ process.cwd() }/${ SCRIPT }` );

let instances;

class FakeSwiper {
	constructor( el, options ) {
		this.el = el;
		this.options = options;
		this.slides = Array.from( el.querySelectorAll( '.swiper-slide' ) );
		this.activeIndex = 0;
		this.realIndex = 0;
		this.slideToLoop = vi.fn( ( index ) => this.go( index ) );
		this.destroy = vi.fn();
		instances.push( this );
		if ( options.on && options.on.afterInit ) {
			options.on.afterInit( this );
		}
	}
	go( index, active = index ) {
		this.realIndex = index;
		this.activeIndex = active;
		this.options.on.slideChange( this );
	}
}

beforeEach( () => {
	instances = [];
	vi.stubGlobal( 'Swiper', FakeSwiper );
	vi.stubGlobal( 'matchMedia', mediaQuery( false ).matchMedia );
} );

async function setup( {
	slides = 3,
	thumbs = true,
	unavailable = [],
	awards = 3,
} = {} ) {
	render( fixture( 'brand-slider.html' ) );
	document.documentElement.classList.add( 'kwv-brand-slider-js' );
	document
		.querySelectorAll( '.wc-block-product' )
		.forEach( ( li, i ) => i >= slides && li.remove() );
	// A product sold only on its brand's site: the plugin's note replaces
	// the price and Add to Cart group.
	document.querySelectorAll( '.wc-block-product' ).forEach( ( li, i ) => {
		if ( unavailable.includes( i ) ) {
			li.querySelector( '.kwv-brand-slide__purchase' )?.remove();
			li.querySelector( '.kwv-brand-slide__content' ).insertAdjacentHTML(
				'beforeend',
				'<p class="kwv-brand-slide__unavailable">Product Not Available Online</p>'
			);
		}
	} );
	// The first product's own awards row.
	const row = document.querySelector(
		'.kwv-brand-slide__awards > .wp-block-group'
	);
	while ( row.children.length > awards ) {
		row.lastElementChild.remove();
	}
	while ( row.children.length < awards ) {
		row.insertAdjacentHTML(
			'beforeend',
			`<figure class="wp-block-image kwv-brand-awards__item"><img src="/a-${ row.children.length }.png" alt=""></figure>`
		);
	}
	if ( ! thumbs ) {
		document.querySelector( '.kwv-brand-slider-thumbs' ).remove();
	}
	await loadScript( SCRIPT );
	const root = document.querySelector( '.kwv-brand-slider' );
	return {
		root,
		main: instances.find( ( s ) => s.el === root ),
		thumbs: instances.find( ( s ) => s.el !== root ),
		strip: document.querySelector( '.kwv-brand-slider__thumbs' ),
		slides: Array.from( root.querySelectorAll( '.wc-block-product' ) ),
	};
}

describe.skipIf( ! PRESENT )( 'brand-slider', () => {
	it( 'decorates the product list as a Swiper with arrows', async () => {
		const { root, main } = await setup();

		expect( root.classList.contains( 'swiper' ) ).toBe( true );
		expect(
			root
				.querySelector( '.wc-block-product-template' )
				.classList.contains( 'swiper-wrapper' )
		).toBe( true );
		expect( main.slides ).toHaveLength( 3 );
		const prev = root.querySelector( '.kwv-brand-slider__arrow--prev' );
		const next = root.querySelector( '.kwv-brand-slider__arrow--next' );
		expect( prev.getAttribute( 'aria-label' ) ).toBe( 'Previous product' );
		expect( next.getAttribute( 'aria-label' ) ).toBe( 'Next product' );
		expect( prev.type ).toBe( 'button' );
		expect( main.options.navigation ).toEqual( {
			prevEl: prev,
			nextEl: next,
		} );
		expect( main.options.keyboard ).toEqual( {
			enabled: true,
			onlyInViewport: true,
		} );
		expect( main.options.speed ).toBe( 450 );
	} );

	it( 'loops with three or more products', async () => {
		const { main } = await setup( { slides: 3 } );

		expect( main.options.loop ).toBe( true );
		expect( main.options.rewind ).toBe( false );
		expect( main.options.loopPreventsSliding ).toBe( false );
	} );

	it( 'rewinds instead of looping with exactly two products', async () => {
		const { main } = await setup( { slides: 2 } );

		expect( main.options.loop ).toBe( false );
		expect( main.options.rewind ).toBe( true );
	} );

	it( 'leaves a single product as it is', async () => {
		const { root } = await setup( { slides: 1 } );

		expect( root.classList.contains( 'kwv-brand-slider--single' ) ).toBe(
			true
		);
		expect( root.classList.contains( 'swiper' ) ).toBe( false );
		expect( instances ).toHaveLength( 0 );
	} );

	it( 'does nothing for an empty collection or one without a product list', async () => {
		render(
			'<div class="kwv-brand-slider"><ul class="wc-block-product-template"></ul></div><div class="kwv-brand-slider"><p>No products</p></div>'
		);

		await loadScript( SCRIPT );

		expect( instances ).toHaveLength( 0 );
		expect(
			document.querySelector( '.kwv-brand-slider--single' )
		).toBeNull();
	} );

	it( 'takes WooCommerce’s dead "#" image link out of the tab order', async () => {
		const { slides } = await setup();

		expect(
			slides[ 0 ]
				.querySelector( 'a[href="#"]' )
				.getAttribute( 'tabindex' )
		).toBe( '-1' );
	} );

	it( 'builds a thumbnail strip from each slide’s own image, with names as fallback', async () => {
		const { strip, thumbs, main } = await setup();
		const buttons = strip.querySelectorAll( '.kwv-brand-slider__thumb' );

		expect(
			strip.parentElement.classList.contains( 'kwv-brand-slider-thumbs' )
		).toBe( true );
		expect( strip.getAttribute( 'role' ) ).toBe( 'group' );
		expect( strip.getAttribute( 'aria-label' ) ).toBe( 'Choose a product' );
		expect( buttons ).toHaveLength( 3 );
		expect( buttons[ 0 ].getAttribute( 'aria-label' ) ).toBe(
			'Show Cruxland Gin 750ml'
		);
		expect( buttons[ 0 ].querySelector( 'img' ).src ).toMatch(
			/\/wp-content\/uploads\/cruxland-gin\.png$/
		);
		expect( buttons[ 0 ].querySelector( 'img' ).alt ).toBe( '' );
		expect( buttons[ 2 ].querySelector( 'img' ) ).toBeNull();
		expect( buttons[ 2 ].textContent ).toBe( 'Cruxland Gift Pack' );
		expect( thumbs.options ).toMatchObject( {
			slidesPerView: 'auto',
			freeMode: true,
			a11y: { enabled: false },
		} );
		expect( main.options.thumbs ).toEqual( { swiper: thumbs } );
	} );

	it( 'skips the strip when no slide has an image', async () => {
		render( fixture( 'brand-slider.html' ) );
		document
			.querySelectorAll( '.kwv-brand-slide__media' )
			.forEach( ( m ) => m.remove() );
		await loadScript( SCRIPT );

		expect(
			document.querySelector( '.kwv-brand-slider__thumbs' )
		).toBeNull();
		expect( instances ).toHaveLength( 1 );
		expect( instances[ 0 ].options.thumbs ).toBeUndefined();
	} );

	it( 'works without a thumbnails host', async () => {
		const { strip, main } = await setup( { thumbs: false } );

		expect( strip ).toBeNull();
		expect( main.options.thumbs ).toBeUndefined();
	} );

	it( 'keeps only the visible product reachable, and marks the current thumbnail', async () => {
		const { main, strip } = await setup();
		const thumbs = strip.querySelectorAll( '.kwv-brand-slider__thumb' );

		expect( main.slides.map( ( s ) => s.inert ) ).toEqual( [
			false,
			true,
			true,
		] );
		expect( thumbs[ 0 ].getAttribute( 'aria-current' ) ).toBe( 'true' );

		main.go( 2 );

		expect( main.slides.map( ( s ) => s.inert ) ).toEqual( [
			true,
			true,
			false,
		] );
		expect( thumbs[ 0 ].hasAttribute( 'aria-current' ) ).toBe( false );
		expect( thumbs[ 2 ].getAttribute( 'aria-current' ) ).toBe( 'true' );
	} );

	it( 're-syncs inert after loop mode moves slides', async () => {
		const { main } = await setup();
		main.activeIndex = 1;

		main.options.on.loopFix( main );

		expect( main.slides.map( ( s ) => s.inert ) ).toEqual( [
			true,
			false,
			true,
		] );
	} );

	it( 'thumbnail click (or Enter/Space) slides to that product', async () => {
		const { main, strip } = await setup();

		strip.querySelectorAll( '.kwv-brand-slider__thumb' )[ 1 ].click();

		expect( main.slideToLoop ).toHaveBeenCalledWith( 1 );
	} );

	it( 'passes the a11y strings, localised when kwvBrandSlider is set', async () => {
		vi.stubGlobal( 'kwvBrandSlider', {
			previous: 'Vorige',
			next: 'Volgende',
			slide: 'Produk {{index}}',
			thumbnails: 'Kies',
			show: 'Wys %s',
		} );
		const { main, strip, root } = await setup();

		expect( main.options.a11y ).toEqual( {
			prevSlideMessage: 'Vorige',
			nextSlideMessage: 'Volgende',
			slideLabelMessage: 'Produk {{index}}',
			slideRole: 'listitem',
			containerRoleDescriptionMessage: null,
			itemRoleDescriptionMessage: null,
		} );
		expect( strip.getAttribute( 'aria-label' ) ).toBe( 'Kies' );
		expect(
			strip.querySelector( 'button' ).getAttribute( 'aria-label' )
		).toBe( 'Wys Cruxland Gin 750ml' );
		expect(
			root
				.querySelector( '.kwv-brand-slider__arrow--prev' )
				.getAttribute( 'aria-label' )
		).toBe( 'Vorige' );
	} );

	it( 'uses the default slide label', async () => {
		const { main } = await setup();

		expect( main.options.a11y.slideLabelMessage ).toBe(
			'Product {{index}} of {{slidesLength}}'
		);
	} );

	it( 'drops transition speed to 0 under reduced motion', async () => {
		vi.stubGlobal( 'matchMedia', mediaQuery( true ).matchMedia );
		const { main, thumbs } = await setup();

		expect( main.options.speed ).toBe( 0 );
		expect( thumbs.options.speed ).toBe( 0 );
	} );

	it( 'stands down without Swiper, restoring the full list', async () => {
		vi.stubGlobal( 'Swiper', undefined );
		const { root } = await setup();

		expect(
			document.documentElement.classList.contains( 'kwv-brand-slider-js' )
		).toBe( false );
		expect( root.classList.contains( 'swiper' ) ).toBe( false );
	} );

	it( 'waits for DOMContentLoaded while the document is loading', async () => {
		render( fixture( 'brand-slider.html' ) );
		const ready = deferReady();
		await loadScript( SCRIPT );
		expect( instances ).toHaveLength( 0 );

		ready();
		expect( instances.length ).toBeGreaterThan( 0 );
	} );

	describe( 'a #product-{ID} hash (product pages redirect here with one)', () => {
		let scrollTo;

		beforeEach( () => {
			scrollTo = vi
				.spyOn( window, 'scrollTo' )
				.mockImplementation( () => {} );
		} );

		afterEach( () => {
			window.history.replaceState( null, '', window.location.pathname );
			vi.restoreAllMocks();
		} );

		it( 'starts on the first product and stays put without one', async () => {
			const { main } = await setup();

			expect( main.options.initialSlide ).toBe( 0 );
			expect( scrollTo ).not.toHaveBeenCalled();
		} );

		it( 'starts on the named product and scrolls the slider into view', async () => {
			window.location.hash = '#product-102';
			const { main } = await setup();

			expect( main.options.initialSlide ).toBe( 1 );
			expect( scrollTo ).toHaveBeenCalledTimes( 1 );
			expect( scrollTo.mock.calls[ 0 ][ 0 ] ).toMatchObject( {
				behavior: 'instant',
			} );
		} );

		it( 'ignores a product that is not in this brand, and other hashes', async () => {
			for ( const hash of [
				'#product-999',
				'#product-',
				'#reviews',
				'#product-102x',
			] ) {
				instances = [];
				window.location.hash = hash;
				const { main } = await setup();
				expect( main.options.initialSlide, hash ).toBe( 0 );
			}
			expect( scrollTo ).not.toHaveBeenCalled();
		} );

		it( 'leaves the scroll position alone on reload or Back/Forward', async () => {
			vi.spyOn( performance, 'getEntriesByType' ).mockReturnValue( [
				{ type: 'back_forward' },
			] );
			window.location.hash = '#product-103';
			const { main } = await setup();

			expect( main.options.initialSlide ).toBe( 2 );
			expect( scrollTo ).not.toHaveBeenCalled();
		} );

		it( 'scrolls to a lone product too', async () => {
			window.location.hash = '#product-101';
			await setup( { slides: 1 } );

			expect( instances ).toHaveLength( 0 );
			expect( scrollTo ).toHaveBeenCalledTimes( 1 );
		} );

		it( 'follows a hash change on the page', async () => {
			const { main } = await setup();

			window.location.hash = '#product-103';
			window.dispatchEvent( new HashChangeEvent( 'hashchange' ) );
			expect( main.slideToLoop ).toHaveBeenLastCalledWith( 2 );

			main.slideToLoop.mockClear();
			window.location.hash = '#product-999';
			window.dispatchEvent( new HashChangeEvent( 'hashchange' ) );
			expect( main.slideToLoop ).not.toHaveBeenCalled();
		} );
	} );

	describe( 'Continue to Shop (hidden for products not sold online)', () => {
		const hidden = () =>
			document
				.querySelector( '.kwv-continue-shopping' )
				.classList.contains( 'is-unavailable' );

		it( 'stays visible while every product on screen is sold here', async () => {
			const { main } = await setup();

			expect( hidden() ).toBe( false );
			main.go( 2 );
			expect( hidden() ).toBe( false );
		} );

		it( 'hides while a product that is not sold online is on screen', async () => {
			const { main } = await setup( { unavailable: [ 1 ] } );

			expect( hidden() ).toBe( false );
			main.go( 1 );
			expect( hidden() ).toBe( true );
			main.go( 2 );
			expect( hidden() ).toBe( false );
		} );

		it( 'starts hidden when the first product is not sold online', async () => {
			await setup( { unavailable: [ 0 ] } );

			expect( hidden() ).toBe( true );
		} );

		it( 'follows the slide on screen in loop mode, not its position in the list', async () => {
			const { main } = await setup( { unavailable: [ 2 ] } );

			// Loop mode reorders slides: real slide 0 sits at activeIndex 2.
			main.slides.unshift( main.slides.pop() );
			main.go( 0, 0 );
			expect( hidden() ).toBe( true );
		} );

		it( 'hides for a lone product that is not sold online', async () => {
			await setup( { slides: 1, unavailable: [ 0 ] } );

			expect( hidden() ).toBe( true );
		} );

		it( 'keeps it for a lone product that is sold here', async () => {
			await setup( { slides: 1 } );

			expect( hidden() ).toBe( false );
		} );
	} );

	describe( 'awards row', () => {
		const ownAwards = () =>
			document.querySelector( '.post-101 .kwv-brand-awards' );
		const linksHost = () =>
			document.querySelector( '.kwv-brand-links__awards' );
		const awardsSwiper = ( within ) =>
			instances.find(
				( s ) =>
					s.el.classList.contains( 'kwv-brand-awards__viewport' ) &&
					within.contains( s.el )
			);

		it( 'leaves six or fewer awards as a plain row', async () => {
			await setup( { awards: 6 } );

			const host = ownAwards();
			expect( awardsSwiper( host ) ).toBeUndefined();
			expect(
				host.classList.contains( 'kwv-brand-awards--slider' )
			).toBe( false );
			expect( host.querySelector( 'button' ) ).toBeNull();
		} );

		it( 'turns more than six awards into a slider between two arrows', async () => {
			await setup( { awards: 7 } );

			const host = ownAwards();
			const swiper = awardsSwiper( host );
			const [ prev, viewport, next ] = host.children;

			expect(
				host.classList.contains( 'kwv-brand-awards--slider' )
			).toBe( true );
			expect( host.getAttribute( 'role' ) ).toBe( 'group' );
			expect( viewport ).toBe( swiper.el );
			expect( viewport.classList.contains( 'swiper' ) ).toBe( true );
			expect( prev.className ).toBe(
				'kwv-brand-awards__arrow kwv-brand-awards__arrow--prev'
			);
			expect( next.className ).toBe(
				'kwv-brand-awards__arrow kwv-brand-awards__arrow--next'
			);
			expect( prev.getAttribute( 'aria-label' ) ).toBe(
				'Previous awards'
			);
			expect( next.getAttribute( 'aria-label' ) ).toBe( 'Next awards' );
			expect( prev.type ).toBe( 'button' );

			const row = viewport.firstElementChild;
			expect( row.classList.contains( 'wp-block-group' ) ).toBe( true );
			expect( row.classList.contains( 'swiper-wrapper' ) ).toBe( true );
			expect( swiper.slides ).toHaveLength( 7 );
			expect( swiper.options ).toMatchObject( {
				slidesPerView: 'auto',
				slidesPerGroupAuto: true,
				spaceBetween: 8,
				speed: 450,
				watchOverflow: true,
				nested: true,
				navigation: { prevEl: prev, nextEl: next },
				a11y: { enabled: false },
			} );
		} );

		it( 'slides without animation for reduced motion', async () => {
			vi.stubGlobal( 'matchMedia', mediaQuery( true ).matchMedia );
			await setup( { awards: 10 } );

			expect( awardsSwiper( ownAwards() ).options.speed ).toBe( 0 );
		} );

		it( 'works on a page with a single product', async () => {
			await setup( { slides: 1, awards: 50 } );

			expect( awardsSwiper( ownAwards() ).slides ).toHaveLength( 50 );
			expect( awardsSwiper( linksHost() ).slides ).toHaveLength( 50 );
		} );

		describe( 'Brand Links copy of the product on screen', () => {
			const images = () =>
				Array.from( linksHost().querySelectorAll( 'img' ) ).map(
					( img ) => img.getAttribute( 'src' )
				);

			it( "shows the first product's awards on load", async () => {
				await setup();

				expect( images() ).toEqual( [
					'/wp-content/uploads/award-1.png',
					'/wp-content/uploads/award-2.png',
					'/wp-content/uploads/award-3.png',
				] );
				expect(
					linksHost().firstElementChild.getAttribute( 'aria-label' )
				).toBe( 'Awards and accolades' );
				expect( linksHost().getAttribute( 'data-product' ) ).toBe(
					'post-101'
				);
				// Not the slide's class, which the stylesheet hides on desktop.
				expect(
					linksHost().firstElementChild.classList.contains(
						'kwv-brand-slide__awards'
					)
				).toBe( false );
			} );

			it( 'follows the slider, and empties for a product without awards', async () => {
				const { main } = await setup();

				main.go( 1 );
				expect( images() ).toEqual( [
					'/wp-content/uploads/award-pink.png',
				] );

				main.go( 2 );
				expect( linksHost().innerHTML ).toBe( '' );
				expect( linksHost().getAttribute( 'data-product' ) ).toBe(
					'post-103'
				);
			} );

			it( "copies the plain row, not the slide's slider markup, and rebuilds its own slider", async () => {
				const { main } = await setup( { awards: 8 } );

				const first = awardsSwiper( linksHost() );
				expect( first.slides ).toHaveLength( 8 );
				expect(
					linksHost().querySelectorAll( '.kwv-brand-awards__arrow' )
				).toHaveLength( 2 );

				main.go( 1 );
				expect( first.destroy ).toHaveBeenCalledWith( true, true );
				expect(
					linksHost().querySelector( '.kwv-brand-awards--slider' )
				).toBeNull();

				main.go( 0 );
				expect( awardsSwiper( linksHost() ) ).not.toBe( first );
				expect(
					linksHost().querySelectorAll( '.kwv-brand-awards__arrow' )
				).toHaveLength( 2 );
			} );

			it( 'does nothing when the product on screen has not changed', async () => {
				const { main } = await setup();
				const before = linksHost().firstElementChild;

				main.go( 0 );
				expect( linksHost().firstElementChild ).toBe( before );
			} );

			it( 'is skipped on a page without the Brand Links holder', async () => {
				render( fixture( 'brand-slider.html' ) );
				linksHost().remove();
				await loadScript( SCRIPT );

				expect( document.querySelector( '[data-product]' ) ).toBeNull();
			} );
		} );
	} );

	// BUG (report #2): the script reads window.matchMedia unguarded at load, so in
	// an environment without it (old embedded webviews) it throws and the slider
	// never starts. Every other theme script guards matchMedia.
	it.fails( 'survives a browser without matchMedia', async () => {
		vi.stubGlobal( 'matchMedia', undefined );

		await setup();

		expect( instances.length ).toBeGreaterThan( 0 );
	} );
} );
