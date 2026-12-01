# NEON RIFT 3D — Stage208 FINAL TACTICAL LIFECYCLE AUDIT
Дата выпуска: 29.11.2026. Каноническая основа: Stage207, архив NEON_RIFT_3D_STAGE207_CAMPAIGN_NAVIGATION_AUDIT_2026-11-29.zip, SHA-256 `f469b86630c5ce0892ecab942d2cffe134554e49a6779e463061b490a747f1e2`.

## 1. Цель и пределы
Финальный независимый цикл аудита интеллекта противников, физического перемещения, взаимодействия тактики и переходов между сценами. Не добавлены новые механики, не изменены параметры урона, экономики, оружия, карт, сетевой протокол или формат сохранений. Исходная Stage207: 740 файлов, CRC и 739 контрольных сумм проверены до редактирования. Сборка Stage208: 49 JS-модулей, проверка совпадения самостоятельной HTML и dist/game.js. SHA-256 HTML `9776b87aa8024c1679dc223b713cfb740a276555af614bc6d9eb538a78e54f48`.

## 2. Воспроизведённые дефекты и исправления
- `17b-tactical-intelligence.js`, `13-enemy-navigation-spawn.js`, `13a-enemy-world-navigation.js`: очищаются ссылки пяти тактических/шасси-кешей и четырёх кешей геометрии/маршрутов, связанные массивы миссий. При смене карты очистка происходит непосредственно в `enterSector`; при выходе из игры проверка ссылки выполняется в `frame`. При обычной паузе объект сцены остаётся тем же, кеши сохраняются. Это освобождает старые ссылки, но не измеряет объём освобождённой памяти сборщиком мусора.
- `12-arsenal-and-game.js`: `g.aiNoise=null` на границе уровня; воспроизведён выстрел через штатный `shoot`, затем новый слушатель при отключённом зрении не должен слышать старый выстрел. На Stage207 восемь из 28 проверок жизненного цикла завершались ошибкой (см. сырой лог). На Stage208 по 28 проверок в index.html и dev.html, все 56 успешны; возобновление сохранения проверено, тождественность кешей во время паузы сохранена.
- `12-arsenal-and-game.js`: сбрасываются `g.mission` и `g.arenaEvent` до построения новой карты/расстановки оборудования. На 11/11 выходах после recovery старые три постамента учитывались при `spawnPowerNodes`. На этих примерах фактическое расположение реакторов было одинаковым, поэтому не утверждается наблюдаемая ошибка их координат; исправлена ошибочная зависимость от старой геометрии. После исправления 99/99 переходов, 407 условий, сравнение с прямым запуском: оборудование, цели и стартовая позиция совпадают, прогресс забега сохранён. Это принудительные переходы через реальный enterSector, не прохождение 99 миссий.
- `00-core-save.js`: идентификатор сборки 208; `27-main-loop-diagnostics.js`: лёгкая проверка владения кешами в кадре. Новые тесты browser_stage208_tactical_lifecycle.py, browser_stage208_sector_isolation.py, browser_stage208_battle_styles.py. В tools/package.py добавлены их вызовы в опциональную браузерную серию; исторические тесты не изменялись.

## 3. Проверки точной финальной сборки
- Короткий цикл всех 100 уровней: 12000 шагов, 343080 условий, 4 секунды на карту, реальное появление волн, движение, огонь; проверка числа боссов на всех 20 соответствующих уровнях. Все 100 успешны; наблюдалось 32 строковых типов, включая boss.
- 7 длительных сценариев (1, 5, 23, 45, 95, 100 × два сценария): 355 секунд моделирования, 11400 шагов, 1330212 условий, 1160 выстрелов. Все 7 JSON-результатов совпали с Stage207 полностью, включая число акторов, движения и проверок. Это не побитовое сравнение всех внутренних состояний каждого кадра.
- 6 стилей/сценариев: неподвижная стрельба, прицельный манёвр и свободный полёт в финальном городе; 4 защищённых и 2 без защиты. 7883 шагов, 1069197 условий, до 28 живых противников, максимальная высота пилота 12.053 м, 21 уничтоженных противников суммарно. Два незащищённых пилота штатно погибли. Нет обнаруженных пересечений корпусов/стен или нечисловых координат проверенных пуль.
- Итого трёх серий: 2,742,489 проверок условий и 31,283 шагов. Счётчик условий включает повторы проверок по кадрам, это не число независимых сценариев. Canvas Chromium, с автоматическими входами; не полное прохождение кампании человеком.
- Браузерные регрессии: 11/11 успешно завершённых уникальных скриптов. Stage179 первый запуск был заблокирован отсутствующим комплектным браузером Playwright; повтор с системным Chromium успешен. В журнале сохранены оба результата.
- 16/16 Python-тестов и build --check повторены после последней правки. В Stage207 и Stage208 отдельно сопоставлены устаревшие проверки и реальные сценарии.

## 4. Исторический набор: честный результат
Запланировано 242 запусков: 240 самостоятельных Node.js-скриптов, Python unittest и build --check. Получено 242 завершённых исходов: 156 успешных, 75 завершённых с ошибкой, 11 остановленных лимитом времени. Не завершено/не получен исход: 0. Для 75 из 75 ошибок совпадает первый текст ошибки с Stage207 (включая ограниченный повтор L100 для Stage134 и ранний полный прогон для Stage106, если применимо). Это не доказывает, что старые тесты либо механики корректны. Старые проверки включают зафиксированные номера сборок, прежнюю геометрию, неполные VM-окружения, а также неразобранные прежние сбои. Ни один старый тест не ослаблялся. Неполный набор не следует называть «все тесты прошли». Некоторые ранние успешные исторические прогоны выполнены после первой версии исправления, до окончательной очистки g.mission/g.arenaEvent; свежие 99 переходов, 100 карт, 7 длительных, 6 боевых сценариев и повтор Python/build проверяют точную финальную версию.

### Ключевые серии навигации
- test_stage196_dense_reservation: код 0; STAGE196 LIFECYCLE 17 cancellations + 4 exclusions + independent local scan and batches PASS 3565859 total checks.
- test_stage197_recovery: код 0; STAGE197 RECOVERY LIFECYCLE 17 cancellations + 4 exclusions + independent local scan and batches PASS 3704114 total checks.
- test_stage198_large_junction: код 0; STAGE198 LARGE JUNCTION LIFECYCLE 17 cancellations + 4 exclusions + independent local scan and batches PASS 11805639 total checks.
- test_stage199_long_apron: код 0; STAGE199 LONG APRON 24 scenarios 2640893 checks max probes 202 max batches 38 PASS.
- test_stage202_turn_junction: код 0; STAGE202 T JUNCTION 24 scenarios 1497288 checks max probes 95 max batches 42 PASS.
- test_stage189_chassis_routes: код 0; STAGE189 CHASSIS 19 routes 432470 PASS.
- test_stage192_traffic_fairness: код 0; STAGE192 481400 PASS.
- test_stage183_navigation_budget: код 0; STAGE183 NAVIGATION: all 11229 PASS.
- test_stage181_species_tactics: код 0; STAGE181 SPECIES AI: 211 PASS; 20 physical legal-route checks.
- test_stage204_airborne_contacts: код 0; STAGE204 AIRBORNE CONTACT all 10442 PASS.
- test_stage206_cold_navigation: код 0; {"fields":12,"checks":66242,"before":{"standing":78662,"terrain":1397894,"collision":439744,"pose":439744},"after":{"standing":29118,"terrain":456262,"collision":213572,"pose":213572}}.
- test_stage173_checkpoint_recovery: код 0; Stage173 checkpoint recovery VM 626 PASS.
- test_stage175_campaign_economy: код 0; STAGE175 ECONOMY: 12253 independent assertions; 100×31 enemy damages, 16 suits, 11 weapons, 12 permanent tracks, three 100-level budgets PASS.

### Ошибки исторических скриптов

| Скрипт | Первый сбой | Сопоставление |
|---|---|---|
| test_stage102_roof_motion_subset | AssertionError [ERR_ASSERTION]: V57 release | полный повтор Stage207 |
| test_stage106_real_stair_seals | AssertionError [ERR_ASSERTION]: L100: no real generated solid riser faces | первый проход Stage207 |
| test_stage107_deck_edge_vertical | ReferenceError: emitLandingDust is not defined | полный повтор Stage207 |
| test_stage109_terrain_body | ReferenceError: landingDustStaticFloor is not defined | полный повтор Stage207 |
| test_stage115_catalog_spawns | AssertionError [ERR_ASSERTION]: same campaign/PvP name and sector | полный повтор Stage207 |
| test_stage134_ceiling_teleports | AssertionError [ERR_ASSERTION]: Canvas fallback real roof hit | ограниченный повтор Stage207 (L100) |
| test_stage139_ceiling_audit | AssertionError [ERR_ASSERTION]: Unknown ceiling 15.4 on map 24 | полный повтор Stage207 |
| test_stage13_controls_upgrades | ReferenceError: emitDashFx is not defined | полный повтор Stage207 |
| test_stage140_finale_geometry | AssertionError [ERR_ASSERTION]: expanded but bounded AABB budget (Stage142 skyforge) | полный повтор Stage207 |
| test_stage143_colossal_architecture | AssertionError [ERR_ASSERTION]: expanded but bounded AABB budget (Stage142 skyforge) | полный повтор Stage207 |
| test_stage144_city_geometry | AssertionError [ERR_ASSERTION]: bounded authored city | полный повтор Stage207 |
| test_stage146_ship_city | AssertionError [ERR_ASSERTION]: bounded city details | полный повтор Stage207 |
| test_stage147_city_routes | AssertionError [ERR_ASSERTION]: bounded city details | полный повтор Stage207 |
| test_stage148_spiral_city | AssertionError [ERR_ASSERTION]: bounded authored props | полный повтор Stage207 |
| test_stage149_street_detail | AssertionError [ERR_ASSERTION]: bounded authored props | полный повтор Stage207 |
| test_stage150_hab_rooms_cover | AssertionError [ERR_ASSERTION]: bounded authored props | полный повтор Stage207 |
| test_stage156_lower_alleys | AssertionError [ERR_ASSERTION]: five physical features per nook, no empty ornamental group | полный повтор Stage207 |
| test_stage15_flying_robots | AssertionError [ERR_ASSERTION]: drone not tagged airborne | полный повтор Stage207 |
| test_stage163_endemic_ecology_fast | ReferenceError: collide is not defined | полный повтор Stage207 |
| test_stage16_smooth_models | ReferenceError: ENDEMIC_GROUND is not defined | полный повтор Stage207 |
| test_stage18_dash_distance | ReferenceError: mpChat is not defined | полный повтор Stage207 |
| test_stage19_operator_pause_armor | ReferenceError: mpChat is not defined | полный повтор Stage207 |
| test_stage20_keybindings_flight | ReferenceError: mpChat is not defined | полный повтор Stage207 |
| test_stage21_support_balance | AssertionError [ERR_ASSERTION]: Space jump from beam was blocked | полный повтор Stage207 |
| test_stage24_end_to_end_balance | ReferenceError: emitShieldFx is not defined | полный повтор Stage207 |
| test_stage25_mobile_controls | ReferenceError: mpChatBind is not defined | полный повтор Stage207 |
| test_stage28_repair_shield_hangar | ReferenceError: jetpackEquipped is not defined | полный повтор Stage207 |
| test_stage29_hangar_categories | ReferenceError: clamp is not defined | полный повтор Stage207 |
| test_stage32_update_save_guard | Error: Unexpected import error: Не удалось импортировать сохранение. Проверь JSON-файл резервной копии. | полный повтор Stage207 |
| test_stage44_atomic_repair_barrier | ReferenceError: navFieldCurrent is not defined | полный повтор Stage207 |
| test_stage50_balcony_worlds | AssertionError [ERR_ASSERTION]: level 100 has fewer than four real balconies | полный повтор Stage207 |
| test_stage51_connected_galleries | AssertionError [ERR_ASSERTION]: sector 100: expected 3 upper galleries, got 0 | полный повтор Stage207 |
| test_stage52_shaped_upper_arenas | AssertionError [ERR_ASSERTION]: sector 100: 0/2 elevated shapes installed | полный повтор Stage207 |
| test_stage53_alternative_stairs | AssertionError [ERR_ASSERTION]: sector 100: wrong number of alternative stair plans | полный повтор Stage207 |
| test_stage54_physical_midlevel_terraces | AssertionError [ERR_ASSERTION]: Stage54 build id | полный повтор Stage207 |
| test_stage55_roofed_guardhouses | AssertionError [ERR_ASSERTION]: V55+ build stamp | полный повтор Stage207 |
| test_stage56_walkable_roof_escapes | AssertionError [ERR_ASSERTION]: V56 release | полный повтор Stage207 |
| test_stage57_autonomous_roof_navigation | AssertionError [ERR_ASSERTION]: V57 release | полный повтор Stage207 |
| test_stage58_physical_roof_battlements | AssertionError [ERR_ASSERTION]: V58 build | полный повтор Stage207 |
| test_stage59_physical_passage_gates | AssertionError [ERR_ASSERTION]: V59+ version | полный повтор Stage207 |
| test_stage60_full_world_physics_audit | AssertionError [ERR_ASSERTION]: stage60+ build identifier | полный повтор Stage207 |
| test_stage61_distinct_landmarks_boss_scale | AssertionError [ERR_ASSERTION]: V61+ build id | полный повтор Stage207 |
| test_stage62_six_unique_walking_worlds | AssertionError [ERR_ASSERTION]: V62+ release | полный повтор Stage207 |
| test_stage63_four_distinct_industrial_arena_routes | AssertionError [ERR_ASSERTION]: V63 build stamp | полный повтор Stage207 |
| test_stage64_physical_balcony_identities | AssertionError [ERR_ASSERTION]: V64+ build stamp | полный повтор Stage207 |
| test_stage65_eight_tactical_ground_routes | AssertionError [ERR_ASSERTION]: V65+ build stamp | полный повтор Stage207 |
| test_stage66_elevated_tactical_routes | AssertionError [ERR_ASSERTION]: V66+ build stamp | полный повтор Stage207 |
| test_stage67_monumental_boss_flight_arena | AssertionError [ERR_ASSERTION]: V67+ build id | полный повтор Stage207 |
| test_stage68_eighty_secondary_combat_yards | AssertionError [ERR_ASSERTION]: V68+ build stamp | полный повтор Stage207 |
| test_stage69_twenty_boss_ground_approaches | AssertionError [ERR_ASSERTION]: V69+ build stamp | полный повтор Stage207 |
| test_stage70_eighty_physical_canopy_silhouettes | AssertionError [ERR_ASSERTION]: Stage70+ build stamp | полный повтор Stage207 |
| test_stage71_twenty_physical_boss_siege_forts | AssertionError [ERR_ASSERTION]: Stage71-or-newer release | полный повтор Stage207 |
| test_stage72_eighty_real_defensive_gatehouses | AssertionError [ERR_ASSERTION]: Stage72-or-newer version | полный повтор Stage207 |
| test_stage73_one_hundred_physical_sentinels | AssertionError [ERR_ASSERTION]: stage 73-or-newer version | полный повтор Stage207 |
| test_stage74_one_hundred_real_ground_bastions | AssertionError [ERR_ASSERTION]: Stage74 release | полный повтор Stage207 |
| test_stage75_one_hundred_real_wall_suspended_gantries | AssertionError [ERR_ASSERTION]: Stage75 version | полный повтор Stage207 |
| test_stage76_one_hundred_real_armoured_firing_ports | AssertionError [ERR_ASSERTION]: Stage76 build version | полный повтор Stage207 |
| test_stage77_wall_cell_sphere_collisions | AssertionError [ERR_ASSERTION]: Canvas fallback has no invisible WebGL solid | полный повтор Stage207 |
| test_stage79_true_circular_wall_collision | AssertionError [ERR_ASSERTION]: V79 build | полный повтор Stage207 |
| test_stage80_physical_boss_courts | AssertionError [ERR_ASSERTION]: Stage80 release stamp | полный повтор Stage207 |
| test_stage81_physical_ordinary_courts | AssertionError [ERR_ASSERTION]: Stage81 build number | полный повтор Stage207 |
| test_stage82_physical_relay_forts | AssertionError [ERR_ASSERTION]: correct build number | полный повтор Stage207 |
| test_stage83_baseline_preservation | AssertionError [ERR_ASSERTION]: L24: old deckCells changed | полный повтор Stage207 |
| test_stage83_extraction_courts | AssertionError [ERR_ASSERTION]: wrong build | полный повтор Stage207 |
| test_stage84_mission_geography | AssertionError [ERR_ASSERTION]: must be V85 successor | полный повтор Stage207 |
| test_stage85_mission_operations | AssertionError [ERR_ASSERTION]: Core authored geometry changed unexpectedly: 03-height-and-collision.js | полный повтор Stage207 |
| test_stage87_physical_archive_plinths | AssertionError [ERR_ASSERTION]: V87 build stamp | полный повтор Stage207 |
| test_stage88_canvas_vertical_equipment | AssertionError [ERR_ASSERTION]: Stage88 build | полный повтор Stage207 |
| test_stage89_canvas_enemy_equipment_routes | AssertionError [ERR_ASSERTION]: Stage89 release tag | полный повтор Stage207 |
| test_stage8_enemy_cover | ReferenceError: enemyBodyHeight is not defined | полный повтор Stage207 |
| test_stage90_actual_terrain_routes | AssertionError [ERR_ASSERTION]: Stage90 L3: diagonal shortcut through steep real ground (29,10)->(30,11) | полный повтор Stage207 |
| test_stage96_actual_checkpoint_hulls | ReferenceError: checkpointEnemyPlacement is not defined | полный повтор Stage207 |
| test_stage98_actual_signal_surge | ReferenceError: endemicBlock is not defined | полный повтор Stage207 |
| test_world_scenes | ReferenceError: stage162Converted is not defined | полный повтор Stage207 |
| test_world_solids | AssertionError [ERR_ASSERTION]: Expected values to be strictly equal: | полный повтор Stage207 |

### Ограничение времени / незавершённые
- test_stage71_medium_quality_physical_siege — тайм-аут 75 с.
- test_stage86_equipment_physics — тайм-аут 75 с.
- test_stage88_world_equipment_vertical — тайм-аут 75 с.
- test_stage100_real_physical_extraction — тайм-аут 180 с.
- test_stage104_real_debris_physics — тайм-аут 180 с.
- test_stage89_actual_npc_equipment_routes — тайм-аут 180 с.
- test_stage92_actual_physical_guidance — тайм-аут 180 с.
- test_stage93_real_mission_interactions — тайм-аут 180 с.
- test_stage94_real_hazard_cover — тайм-аут 180 с.
- test_stage95_actual_spawn_safety — тайм-аут 180 с.
- test_stage99_actual_loot_world — тайм-аут 180 с.

### Дополнительные ограниченные повторы
- st208fix_test_stage134_ceiling_teleports: код 1, {'LEVELS': '100'}.
- st208_test_stage134_ceiling_teleports: код 1, {'LEVELS': '100'}.
- st208fix_test_stage100_real_physical_extraction: код 124, {'LEVELS': '1,5,45,95,100'}.
- st208fix_test_stage104_real_debris_physics: код 0, {'LEVELS': '1,5,45,95,100'}.
- st208fix_test_stage86_equipment_physics: код 0, {'FIRST': '96', 'LAST': '100'}.
- st208fix_test_stage88_world_equipment_vertical: код 0, {'FIRST': '96', 'LAST': '100'}.

## 5. Оставшиеся ограничения
- Старые сценарии со сложными диагональными и длинными перекрёстками, более шести участников поворота, и некоторые более сложные геометрии не признаны решёнными. Основные матрицы проходят, отказ резервирования безопасен, но не гарантирует достижения любой цели.
- Тактические наблюдения обновляются с интервалом .25–.438 с. Проверки непосредственной линии огня и память существуют, однако состояние видимости между опросами дискретно; абсолютное отсутствие кратковременной устаревшей информации не доказано.
- Нет настоящего GPU WebGL и физического Android, нет измерений аппаратного FPS, общего потребления RAM или длительной реальной сетевой сессии. VM с полной геометрией не равна реальному WebGL-рендеру.
- Не выполнено полное прохождение 100 миссий человеком. Не доказана глобальная безошибочность; старые ошибки требуют отдельной оценки, особенно если соответствующий сценарий обнаружится в реальной игре.
- Считаю разумным завершить активное расширение ИИ и перейти к практической проверке стабильности/интереса боя. Это решение о границе текущего цикла, а не сертификат отсутствия дефектов.

## 6. Воспроизводимость
Внешний полный журнал содержит результаты запуска, первичный и повторный тест Stage207, матрицы и исходные журналы, а также скрипты запуска. Код 0 — успешный процесс; 1 — ошибка; 124 — остановка лимитом. Новый архив создаётся через included/make_sums/make_zip, отдельно проверяется CRC, SHA256SUMS, сохранность всех путей Stage207 и равенство standalone HTML. Единая команда package.py со всеми опциональными историческими и браузерными режимами не завершалась одним запуском.
