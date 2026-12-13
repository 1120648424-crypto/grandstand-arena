import os
import re
from base64 import b64encode
from urllib.parse import parse_qs, urlsplit

import pytest
from playwright.sync_api import expect, sync_playwright


URL = os.getenv("VENUE_TEST_URL", "http://127.0.0.1:4173")
WEBGL_ARGS = ["--enable-webgl", "--ignore-gpu-blocklist"]


def goto_venue(page):
    page.goto(URL, wait_until="domcontentloaded")
    page.locator('[data-tab="guest"]').click()
    page.locator('#inviteCode').fill('VENUE123')
    page.locator('#guestJoin').click()
    expect(page.locator('#home')).to_be_hidden()


def open_venue(page):
    goto_venue(page)
    expect(page.locator("#presence")).to_have_text("1 / 6 人", timeout=8000)


def choose_seat(page, label):
    page.get_by_role("button", name="座位图").click()
    seat = page.locator(f'button[data-seat="{label}"]')
    expect(seat).to_have_attribute("data-state", "available")
    seat.click()
    expect(page.locator("#seatStatus")).to_have_text(f"正在前往 {label}")


def walk_until(page, key, axis, target, sign):
    page.keyboard.down(key)
    try:
        page.wait_for_function(
            """({axis, target, sign}) => {
                const position = document.querySelector('#seatStatus').dataset.playerPosition;
                return Number(position.split(',')[axis]) * sign >= target * sign;
            }""",
            arg={"axis": axis, "target": target, "sign": sign},
            timeout=10000,
        )
    finally:
        page.keyboard.up(key)


def count_floor_pixels(page, theme):
    screenshot = page.locator("#stage").screenshot(animations="disabled")
    png = b64encode(screenshot).decode("ascii")
    return page.evaluate("""async ({png, theme}) => {
        const image = new Image();
        image.src = `data:image/png;base64,${png}`;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(image, 0, 0);
        const {data} = ctx.getImageData(canvas.width * .12, canvas.height * .46,
            canvas.width * .76, canvas.height * .54);
        const matchesFloor = theme === 'football'
            ? (r, g, b) => g >= 54 && g > r * 1.3 && g > b * 1.15
            : (r, g, b) => r >= 128 && g > r * .68 && g < r * .95 && b < g * .78;
        let count = 0;
        for (let i = 0; i < data.length; i += 4) {
            if (matchesFloor(data[i], data[i + 1], data[i + 2])) count++;
        }
        return count;
    }""", {"png": png, "theme": theme})


@pytest.mark.parametrize("theme", ["football", "basketball"])
@pytest.mark.parametrize("capacity,side_x,front_z,rear_z,row_z,seat_x,label,next_seat", [
    (6, 2.5, -3, 8.8, 1.98, 1.5, "C05", "B04"),
    (16, -4.25, -1.6, 14.8, 5.58, -3.05, "D03", "B05"),
])
def test_sports_room_walks_both_sides_and_sits(theme, capacity, side_x, front_z, rear_z, row_z, seat_x, label, next_seat):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        page = browser.new_page(viewport={"width": 1120, "height": 780})
        open_venue(page)
        page.get_by_label("场馆主题").select_option(theme)
        page.get_by_label("房间人数上限").select_option(str(capacity))
        stage = page.locator("#stage")
        expect(stage).to_have_attribute("data-venue-theme", theme)
        expect(stage).to_have_attribute("data-visible-players", "0")
        expect(page.locator("#presence")).to_have_text(f"1 / {capacity} 人")
        assert count_floor_pixels(page, theme) > 1200, f"{theme} floor should be visible from the entrance"

        page.get_by_role("button", name="座位图").click()
        expect(page.locator("#seatMap button[data-seat]")).to_have_count(capacity)
        page.get_by_role("button", name="关闭座位图").click()
        walk_until(page, "w", 1, front_z, -1)
        right = side_x > 0
        walk_until(page, "a" if right else "d", 0, -side_x, -1 if right else 1)
        walk_until(page, "s", 1, rear_z, 1)
        walk_until(page, "d" if right else "a", 0, side_x, 1 if right else -1)
        walk_until(page, "w", 1, row_z, -1)
        walk_until(page, "a" if right else "d", 0, seat_x, -1 if right else 1)
        sit = page.get_by_role("button", name=f"坐下 · {label}", exact=True)
        expect(sit).to_be_visible()
        sit.click()
        expect(page.locator("#seatStatus")).to_have_text(f"{label} · 已入座")
        page.get_by_role("button", name="离座", exact=True).click()
        expect(sit).to_be_visible()
        expect(page.locator("#seatStatus")).to_have_text("在过道")

        choose_seat(page, next_seat)
        expect(page.locator("#seatStatus")).to_have_text(f"{next_seat} · 已入座", timeout=18000)
        page.get_by_role("button", name="离座", exact=True).click()
        expect(page.locator("#seatStatus")).to_have_text("在过道")
        browser.close()


@pytest.mark.parametrize("capacity,side_x,row_z,seat_x,label", [
    (6, 2.5, 1.98, 1.5, "C05"),
    (16, -4.25, 5.58, -3.05, "D03"),
])
def test_manual_walk_via_side_aisle_then_sit_without_opening_map(capacity, side_x, row_z, seat_x, label):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        page = browser.new_page(viewport={"width": 1000, "height": 750})
        open_venue(page)
        page.get_by_label("房间人数上限").select_option(str(capacity))
        expect(page.locator("#presence")).to_have_text(f"1 / {capacity} 人")
        expect(page.locator("#seatStatus")).to_have_text("在过道")

        right = side_x > 0
        walk_until(page, "d" if right else "a", 0, side_x, 1 if right else -1)
        walk_until(page, "w", 1, row_z, -1)
        walk_until(page, "a" if right else "d", 0, seat_x, -1 if right else 1)
        sit = page.get_by_role("button", name=f"坐下 · {label}", exact=True)
        expect(sit).to_be_visible()
        sit.click()
        expect(page.locator("#seatStatus")).to_have_text(f"{label} · 已入座")
        expect(page.get_by_role("dialog")).to_be_hidden()

        page.get_by_role("button", name="离座", exact=True).click()
        expect(sit).to_be_visible()
        expect(page.locator("#seatStatus")).to_have_text("在过道")
        browser.close()


@pytest.mark.parametrize("theme", ["esports", "football", "basketball"])
def test_clicking_each_row_in_both_rooms_follows_the_aisle_then_sits(theme):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        page = browser.new_page(viewport={"width": 1365, "height": 900})
        open_venue(page)
        page.get_by_label("场馆主题").select_option(theme, timeout=3000)
        page.get_by_label("房间人数上限").select_option("16")
        expect(page.locator("#presence")).to_have_text("1 / 16 人")
        expect(page.locator("#stage")).to_have_attribute("data-room-width", "19.6")
        expect(page.locator("#stage")).to_have_attribute("data-room-depth", "33.55")
        expect(page.locator("#stage")).to_have_attribute("data-visible-players", "0")

        for seat in ("B05", "C04", "D04", "E05"):
            choose_seat(page, seat)
            expect(page.locator("#seatStatus")).to_have_text(f"{seat} · 已入座", timeout=18000)

        page.get_by_label("房间人数上限").select_option("6")
        expect(page.locator("#presence")).to_have_text("1 / 6 人")
        for seat in ("B04", "C05", "D04"):
            choose_seat(page, seat)
            expect(page.locator("#seatStatus")).to_have_text(f"{seat} · 已入座", timeout=18000)

        page.get_by_role("button", name="离座", exact=True).click()
        expect(page.locator("#seatStatus")).to_have_text("在过道")
        x, z = map(float, page.locator("#seatStatus").get_attribute("data-player-position").split(","))
        assert abs(x + 1.15) <= 0.15
        assert abs(z - 3.75) <= 0.15
        browser.close()


@pytest.mark.parametrize("theme,capacity,row_z,front_x,front_seat", [
    ("football", 6, -1.4, 1.15, "B05"),
    ("basketball", 16, 0.15, 2.8, "B06"),
])
def test_manual_first_row_seating_from_center_aisle_and_front(theme, capacity, row_z, front_x, front_seat):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        page = browser.new_page(viewport={"width": 1000, "height": 750})
        open_venue(page)
        page.get_by_label("场馆主题").select_option(theme)
        if capacity != 6:
            page.get_by_label("房间人数上限").select_option(str(capacity))
        expect(page.locator("#presence")).to_have_text(f"1 / {capacity} 人")
        expect(page.locator("#walkToggle")).to_be_hidden()

        walk_until(page, "w", 1, row_z, -1)
        expect(page.get_by_role("button", name=re.compile(r"^坐下 · B0[45]$"))).to_be_visible()
        walk_until(page, "d", 0, 0.18, 1)
        expect(page.get_by_role("button", name="坐下 · B05", exact=True)).to_be_visible()

        walk_until(page, "w", 1, row_z - 0.85, -1)
        walk_until(page, "d", 0, front_x - 0.12, 1)
        sit = page.get_by_role("button", name=f"坐下 · {front_seat}", exact=True)
        expect(sit).to_be_visible()
        sit.click()
        expect(page.locator("#seatStatus")).to_have_text(f"{front_seat} · 已入座")
        page.get_by_role("button", name="离座", exact=True).click()
        expect(sit).to_be_visible()
        expect(page.locator("#seatStatus")).to_have_text("在过道")
        browser.close()


def test_mouse_drag_over_the_screen_changes_the_view_by_default():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        page = browser.new_page(viewport={"width": 1120, "height": 780})
        open_venue(page)
        follow = page.get_by_role("button", name="拖动视角", exact=True)
        screen = page.locator("#screen")
        bounds = screen.bounding_box()
        start_x = bounds["x"] + bounds["width"] * .06
        start_y = bounds["y"] + bounds["height"] * .08
        assert page.evaluate("([x, y]) => Boolean(document.elementFromPoint(x, y)?.closest('#screen'))",
                             [start_x, start_y])
        camera_transform = "document.querySelector('#screen').parentElement.style.transform"
        initial_view = page.evaluate(camera_transform)

        page.mouse.move(start_x, start_y)
        page.mouse.down()
        page.mouse.move(start_x + 60, start_y + 36, steps=5)
        page.mouse.up()
        page.wait_for_function(f"initial => {camera_transform} !== initial", arg=initial_view)
        browser.close()


def test_reactions_are_visible_to_the_sender():
    reactions = [
        ("👏 鼓掌", "clap", "鼓掌"),
        ("🎆 烟花", "flare", "烟花"),
        ("抽烟", "smoke", "抽烟"),
        ("吐槟榔", "betel", "吐槟榔"),
    ]
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        page = browser.new_page(viewport={"width": 1000, "height": 750})
        open_venue(page)

        for button, reaction, label in reactions:
            page.wait_for_timeout(400)
            if reaction == "betel":
                page.locator("#extraReactions").click()
            page.get_by_role("button", name=button, exact=True).click()
            effect = page.locator(f'#effects [data-reaction-effect="{reaction}"]')
            expect(effect).to_be_visible()
            expect(effect).to_contain_text(label)

        browser.close()


def test_room_reactions_are_visible_to_the_sender_and_other_viewers():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        sender = browser.new_page(viewport={"width": 1000, "height": 750})
        observer = browser.new_page(viewport={"width": 1000, "height": 750})
        open_venue(sender)
        goto_venue(observer)
        expect(observer.locator("#presence")).to_have_text("2 / 6 人", timeout=8000)
        expect(sender.locator("#presence")).to_have_text("2 / 6 人")

        sender.get_by_role("button", name="🎆 烟花", exact=True).click()
        for page in (sender, observer):
            effect = page.locator('#effects [data-reaction-effect="flare"]')
            expect(effect).to_be_visible()
            expect(effect).to_contain_text("烟花")

        browser.close()


def test_drag_can_be_locked_and_seat_map_fits_a_phone():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        page = browser.new_page(viewport={"width": 390, "height": 844}, is_mobile=True)
        page_errors = []
        page.on("pageerror", lambda error: page_errors.append(str(error)))
        open_venue(page)
        camera_transform = "document.querySelector('#screen').parentElement.style.transform"
        page.wait_for_function(camera_transform)
        canvas = page.locator("#stage > canvas")
        bounds = canvas.bounding_box()
        x = bounds["x"] + bounds["width"] * 0.18
        y = bounds["y"] + bounds["height"] * 0.42

        def move_mouse():
            page.mouse.move(x, y)
            page.mouse.move(x + 70, y + 28, steps=6)

        follow = page.get_by_role("button", name="拖动视角", exact=True)
        expect(follow).to_have_attribute("aria-pressed", "true")
        initial_view = page.evaluate(camera_transform)
        move_mouse()
        assert page.evaluate(camera_transform)==initial_view

        follow.click()
        expect(follow).to_have_attribute("aria-pressed", "false")
        fixed_view = page.evaluate(camera_transform)
        move_mouse()
        assert page.evaluate(f"async () => {{await new Promise(requestAnimationFrame); return {camera_transform};}}") == fixed_view

        follow.click()
        bounds = page.locator("#stage > canvas").bounding_box()
        drag_x = bounds["x"] + bounds["width"] * .86
        drag_y = bounds["y"] + bounds["height"] * .48
        page.mouse.move(drag_x, drag_y)
        page.mouse.down()
        page.mouse.move(drag_x - 55, drag_y + 32, steps=5)
        page.mouse.up()
        page.wait_for_function(f"initial => {camera_transform} !== initial", arg=fixed_view)

        follow.click()
        page.reload(wait_until="domcontentloaded")
        expect(page.locator("#home")).to_be_hidden()
        expect(follow).to_have_attribute("aria-pressed", "false")
        follow.click()
        expect(follow).to_have_attribute("aria-pressed", "true")
        page.wait_for_function(camera_transform)
        initial_view = page.evaluate(camera_transform)
        page.mouse.move(x,y)
        page.mouse.down()
        page.mouse.move(x+50,y+22,steps=5)
        page.mouse.up()
        page.wait_for_function(f"initial => {camera_transform} !== initial", arg=initial_view)
        expect(page.locator("#presence")).to_have_text("1 / 6 人")

        capacity = page.get_by_label("房间人数上限")
        expect(capacity).to_be_visible()
        assert capacity.bounding_box()["x"] + capacity.bounding_box()["width"] <= 390
        page.get_by_role("button", name="座位图").click()
        panel = page.get_by_role("dialog", name="座位图")
        expect(panel.locator("button[data-seat]")).to_have_count(6)
        row = panel.locator(".seat-map-row").first
        expect(row.locator(".seat-map-aisle")).to_have_count(1)
        expect(row.locator(".seat-map-row-label")).to_have_attribute("aria-label", "B排")
        assert row.locator('button[data-seat="B05"]').evaluate("node => node.previousElementSibling.className") == "seat-map-aisle"
        assert panel.bounding_box()["width"] <= 390
        last = panel.locator('button[data-seat="D05"]')
        assert last.bounding_box()["x"] + last.bounding_box()["width"] <= 390
        assert not page_errors, page_errors
        browser.close()


@pytest.mark.parametrize("theme", ["esports", "football", "basketball"])
def test_two_viewers_see_occupancy_and_can_switch_room_capacity(theme):
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        first = browser.new_page(viewport={"width": 1000, "height": 750})
        second = browser.new_page(viewport={"width": 1000, "height": 750})
        open_venue(first)
        if theme != "esports":
            first.get_by_label("场馆主题").select_option(theme)
        expect(first.locator("#presence")).to_have_text("1 / 6 人")
        expect(first.locator("#stage")).to_have_attribute("data-visible-players", "0")
        goto_venue(second)
        if theme != "esports":
            second.get_by_label("场馆主题").select_option(theme)
        expect(second.locator("#presence")).to_have_text("2 / 6 人", timeout=8000)
        capacity = second.get_by_label("房间人数上限")
        expect(capacity).to_be_visible()
        expect(capacity).to_have_value("6")
        expect(capacity.locator("option")).to_have_text(["6 人房", "16 人房"])

        choose_seat(first, "D04")
        second.get_by_role("button", name="座位图").click()
        expect(second.locator("#seatMap button[data-seat]")).to_have_count(6)
        seat = second.locator('button[data-seat="D04"]')
        expect(seat).to_have_attribute("data-state", "reserved")
        seat.click()
        expect(second.get_by_role("dialog")).to_be_visible()
        details = second.locator("#seatMapDetails")
        expect(details).to_contain_text(re.compile(r"D04 · 观众 [1-6] · "))
        occupant = details.inner_text().split(" · ")[1]
        expect(first.locator("#seatStatus")).to_have_text("D04 · 已入座", timeout=18000)
        expect(seat).to_have_attribute("data-state", "occupied")
        expect(second.locator("#stage")).to_have_attribute("data-visible-players", "1")
        seat.click()
        expect(details).to_have_text(f"D04 · {occupant} · 已入座")

        second.get_by_role("button", name="关闭座位图").click()
        capacity.select_option("16")
        expect(second.locator("#presence")).to_have_text("1 / 16 人")
        expect(first.locator("#presence")).to_have_text("1 / 6 人")
        expect(second.locator("#stage")).to_have_attribute("data-venue-theme", theme)
        expect(first.locator("#stage")).to_have_attribute("data-room-width", "11.2")
        expect(second.locator("#stage")).to_have_attribute("data-room-width", "19.6")
        expect(first.locator("#stage")).to_have_attribute("data-room-depth", "25.3")
        second.get_by_role("button", name="座位图").click()
        expect(second.locator("#seatMap button[data-seat]")).to_have_count(16)
        expect(second.locator('button[data-seat="E06"]')).to_be_enabled()
        expect(seat).to_have_attribute("data-state", "available")
        expect(second.locator("#stage")).to_have_attribute("data-visible-players", "0")
        browser.close()


def test_switching_theme_rejoins_room_without_replacing_the_screen():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        first = browser.new_page(viewport={"width": 1120, "height": 780})
        second = browser.new_page(viewport={"width": 1120, "height": 780})
        open_venue(first)
        first.locator("#roomCapacity").select_option("16")
        expect(first.locator("#presence")).to_have_text("1 / 16 人")
        open_venue(second)
        second.locator("#roomCapacity").select_option("16")
        expect(second.locator("#presence")).to_have_text("2 / 16 人")

        follow = first.get_by_role("button", name="拖动视角", exact=True)
        follow.click()
        first.evaluate("""() => {
            window.testPlayer = document.createElement('video');
            testPlayer.id = 'test-player';
            document.querySelector('#screen').append(testPlayer);
        }""")
        choose_seat(first, "B04")
        second.get_by_role("button", name="座位图").click()
        old_seat = second.locator('button[data-seat="B04"]')
        expect(old_seat).to_have_attribute("data-state", "reserved")

        first.get_by_label("场馆主题").select_option("football", timeout=3000)
        expect(first.locator("#stage")).to_have_attribute("data-venue-theme", "football")
        expect(first.locator("#roomCapacity")).to_have_value("16")
        expect(first.locator("#seatStatus")).to_have_text("在过道")
        expect(first.locator("#presence")).to_have_text("1 / 16 人")
        expect(first.locator("#stage")).to_have_attribute("data-visible-players", "0")
        expect(follow).to_have_attribute("aria-pressed", "false")
        assert first.evaluate("testPlayer === document.querySelector('#screen #test-player')")
        first.get_by_role("button", name="座位图").click()
        expect(first.locator("#seatMap button[data-seat]")).to_have_count(16)
        expect(first.locator('button[data-seat="B04"]')).to_have_attribute("data-state", "available")

        expect(second.locator("#presence")).to_have_text("1 / 16 人")
        expect(old_seat).to_have_attribute("data-state", "available")
        old_seat.click()
        expect(second.locator("#seatStatus")).to_have_text("B04 · 已入座", timeout=18000)
        browser.close()


def test_switching_theme_during_seat_selection():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        page = browser.new_page(viewport={"width": 1120, "height": 780})
        open_venue(page)
        theme = page.get_by_label("场馆主题")
        expect(theme).to_have_value("esports", timeout=3000)
        delayed = []
        action_pattern = "**/arena-room/action?*action=reserve"
        page.route(action_pattern, lambda route: delayed.append(route), times=1)
        page.get_by_role("button", name="座位图").click()
        with page.expect_request(action_pattern):
            page.locator('button[data-seat="B04"]').click()
        page.keyboard.press("Escape")
        with page.expect_request("**/arena-room/events?*") as football_join:
            theme.select_option("football")
        expect(page.locator("#stage")).to_have_attribute("data-venue-theme", "football")
        expect(page.locator("#presence")).to_have_text("1 / 6 人")
        with page.expect_request("**/arena-room/events?*") as esports_join:
            theme.select_option("esports")
        expect(page.locator("#stage")).to_have_attribute("data-venue-theme", "esports")
        expect(page.locator("#presence")).to_have_text("1 / 6 人")

        def session(request):
            return parse_qs(urlsplit(request.url).query)["session"][0]

        assert len({session(delayed[0].request), session(football_join.value), session(esports_join.value)}) == 3
        assert parse_qs(urlsplit(delayed[0].request.url).query).get("selfId")
        with page.expect_response(action_pattern) as stale_reservation:
            delayed[0].continue_()
        assert stale_reservation.value.status == 403
        expect(page.locator("#seatStatus")).to_have_text("在过道")
        page.get_by_role("button", name="座位图").click()
        expect(page.locator('button[data-seat="B04"]')).to_have_attribute("data-state", "available")
        browser.close()


def send_chat(page, message):
    if page.locator("#chatPanel").is_hidden():
        page.locator("#chatToggle").click()
    page.locator("#msg").fill(message)
    page.get_by_role("button", name="发送", exact=True).click()


def test_switching_theme_isolates_sports_rooms_and_cycles_both_sizes():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        football = browser.new_page(viewport={"width": 1120, "height": 780})
        basketball = browser.new_page(viewport={"width": 1120, "height": 780})
        open_venue(football)
        football.get_by_label("场馆主题").select_option("football")
        expect(football.locator("#presence")).to_have_text("1 / 6 人")
        open_venue(basketball)
        basketball.get_by_label("场馆主题").select_option("basketball", timeout=3000)
        expect(basketball.locator("#presence")).to_have_text("1 / 6 人")
        expect(football.locator("#presence")).to_have_text("1 / 6 人")

        for page in (football, basketball):
            choose_seat(page, "D04")
        for page in (football, basketball):
            expect(page.locator("#seatStatus")).to_have_text("D04 · 已入座", timeout=18000)
            expect(page.locator("#stage")).to_have_attribute("data-visible-players", "0")

        send_chat(football, "足球看台")
        send_chat(basketball, "篮球看台")
        expect(football.locator("#messages li")).to_have_text(["你 · 足球看台"])
        expect(basketball.locator("#messages li")).to_have_text(["你 · 篮球看台"])

        basketball.get_by_label("场馆主题").select_option("football")
        expect(basketball.locator("#presence")).to_have_text("2 / 6 人")
        expect(basketball.locator("#messages li")).to_have_count(0)
        send_chat(football, "同房可见")
        expect(basketball.locator("#messages li")).to_have_text([re.compile(r"观众 [1-6] · 同房可见")])
        basketball.get_by_role("button", name="座位图").click()
        expect(basketball.locator('button[data-seat="D04"]')).to_have_attribute("data-state", "occupied")
        basketball.close()
        expect(football.locator("#presence")).to_have_text("1 / 6 人")
        football.locator("#chatClose").click()

        for capacity, width in ((6, "11.2"), (16, "19.6")):
            football.get_by_label("房间人数上限").select_option(str(capacity))
            for theme in ("esports", "football", "basketball", "esports"):
                football.get_by_label("场馆主题").select_option(theme)
                expect(football.locator("#stage")).to_have_attribute("data-venue-theme", theme)
                expect(football.locator("#stage")).to_have_attribute("data-room-width", width)
                expect(football.locator("#presence")).to_have_text(f"1 / {capacity} 人")
                expect(football.locator("#seatStatus")).to_have_text("在过道")
                football.get_by_role("button", name="座位图").click()
                expect(football.locator("#seatMap button[data-seat]")).to_have_count(capacity)
                football.get_by_role("button", name="关闭座位图").click()
        browser.close()


def test_switching_theme_clears_in_progress_reaction_effects():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        page = browser.new_page(viewport={"width": 1120, "height": 780}, reduced_motion="reduce")
        page.route("**/assets/quaternius/**", lambda route: route.fulfill(status=404))
        open_venue(page)
        page.get_by_role("button", name="拖动视角", exact=True).click()
        theme = page.get_by_label("场馆主题")
        stage = page.locator("#stage")
        def capture():
            # Floating controls overlap the stage. Keep their hover state identical.
            page.mouse.move(4, 4)
            return stage.screenshot(animations="disabled")

        theme.select_option("football")
        expect(page.locator("#presence")).to_have_text("1 / 6 人")
        clean_football = capture()
        theme.select_option("esports")
        expect(page.locator("#presence")).to_have_text("1 / 6 人")
        clean_esports = capture()
        page.get_by_role("button", name="抽烟", exact=True).click()
        expect(page.locator("#smokeView")).to_be_visible()
        page.wait_for_timeout(1550)  # Avatar exhalation follows the inhale animation.
        assert capture() != clean_esports
        theme.select_option("football")
        expect(stage).to_have_attribute("data-venue-theme", "football")
        expect(page.locator("#presence")).to_have_text("1 / 6 人")
        expect(page.locator("#smokeView")).to_be_hidden()
        assert capture() == clean_football
        browser.close()


def test_chat_draft_survives_room_connection():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        page = browser.new_page(viewport={"width": 1120, "height": 780})
        open_venue(page)
        delayed = []
        page.route("**/arena-room/events?*", lambda route: delayed.append(route), times=1)
        with page.expect_request("**/arena-room/events?*"):
            page.get_by_label("场馆主题").select_option("football")
        expect(page.locator("#presence")).to_have_text("正在连接房间")
        send_chat(page, "开场见")
        expect(page.locator("#msg")).to_have_value("开场见")
        delayed[0].continue_()
        expect(page.locator("#presence")).to_have_text("1 / 6 人")
        page.get_by_role("button", name="发送", exact=True).click()
        expect(page.locator("#messages li")).to_have_text(["你 · 开场见"])
        expect(page.locator("#msg")).to_have_value("")
        browser.close()


def test_static_sports_chat_stays_in_its_selected_room():
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or None, headless=True, args=WEBGL_ARGS)
        context = browser.new_context(viewport={"width": 1120, "height": 780})
        context.route("**/arena-mode", lambda route: route.fulfill(status=404))
        page = context.new_page()
        legacy = context.new_page()
        for tab in (page, legacy):
            goto_venue(tab)
            expect(tab.locator("#presence")).to_have_text("本地预览")
        legacy.evaluate("""() => {
            window.legacyMessages = [];
            window.legacyChannel = new BroadcastChannel('grandstand-audience:6:private:VENUE123');
            legacyChannel.onmessage = ({data}) => {
                if (data.capacity === 6) legacyMessages.push(data.data.message);
            };
        }""")
        theme = page.get_by_label("场馆主题")
        theme.select_option("football")
        expect(page.locator("#presence")).to_have_text("本地预览")
        send_chat(page, "足球开场")
        theme.select_option("esports")
        expect(page.locator("#presence")).to_have_text("本地预览")
        send_chat(page, "电竞开场")
        legacy.wait_for_function("legacyMessages.includes('电竞开场')")
        assert legacy.evaluate("legacyMessages") == ["电竞开场"]
        browser.close()
