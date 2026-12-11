/**
 * Moscow bank coverage catalogue.
 * Discovery registry only: no quote is route-eligible until the exact cash desk,
 * rate directions, freshness, fees and cash availability have been verified.
 */
export type BankSourceStatus =
  | "official_branch_rates"
  | "official_office_selector"
  | "official_branch_registry"
  | "official_city_rates_only"
  | "source_to_verify";

export interface BankSourceEntry {
  id: string;
  name: string;
  status: BankSourceStatus;
  officialUrl?: string;
  notes: string;
}

export const MOSCOW_BANK_CATALOG: BankSourceEntry[] = [
  { id: "transstroybank", name: "Трансстройбанк", status: "official_branch_rates", officialUrl: "https://transstroybank.ru/chastnym-klientam/currency-exchange/moskva/", notes: "Официальная страница перечисляет московские кассы с адресами и курсами. В таблице «Продать» — клиент продаёт USD банку (bank_buys), «Купить» — клиент покупает USD у банка (bank_sells); комиссию и лимиты по купюрам проверять отдельно." },
  { id: "norvik", name: "Норвик Банк", status: "official_branch_rates", officialUrl: "https://norvikbank.ru/retail/currency/usd/", notes: "Официальная USD-страница показывает офисы, адреса, время обновления и опубликованное наличие. «Банк покупает» = bank_buys, «Банк продаёт» = bank_sells; наличие подтверждать звонком." },
  { id: "expobank", name: "Экспобанк", status: "official_branch_rates", officialUrl: "https://www.expobank.ru/service/exchange/", notes: "Официальная страница содержит отдельные USD-таблицы по filial_id и карточки московских офисов. Курсы справочные; комиссии по сдаче USD могут зависеть от серии банкнот." },
  { id: "kamkombank", name: "КАМКОМБАНК", status: "official_branch_rates", officialUrl: "https://backbron.kamkombank.ru/v1/currency/exchange", notes: "Официальный API возвращает USD buy/sell по address_id каждой кассы; адреса, координаты и расписание берутся из официального address-list API. Остаток наличных и комиссии уточнять отдельно." },
  { id: "akibank", name: "Акибанк", status: "official_branch_rates", officialUrl: "https://www.akibank.ru/all-courses/", notes: "Официальный курс Москвы связан с единственным опубликованным московским кассовым офисом №7; адрес и график подтверждаются официальной страницей филиала." },
  { id: "bank-kazani", name: "Банк Казани", status: "official_branch_registry", officialUrl: "https://www.cbr.ru/finorg/foinfo/branches/?id=1315037840643", notes: "В справочник добавлены 10 действующих московских подразделений из реестра Банка России. Банк официально подтверждает валютно-обменные операции в московских офисах, но серверный доступ к собственным курсам пока нестабилен; котировки не подставляются и маршруты не строятся до получения официального тарифа." },
  { id: "druzhba", name: "Банк Дружба", status: "official_branch_rates", officialUrl: "https://bankd.ru/chastnym-litsam/obmen-valyuty/?city=2140&spb=N", notes: "Официальная страница Москвы содержит отдельные вкладки и USD-таблицы для Воронцовского и Никольского офисов; контактная страница подтверждает адреса и телефоны. Курсы справочные и требуют подтверждения." },
  { id: "akcept", name: "Акцепт", status: "official_branch_registry", officialUrl: "https://www.cbr.ru/finorg/foinfo/branches/?id=1315037839678", notes: "Реестр Банка России подтверждает московский филиал на Пятницкой, 76, помещение 1/2. Официальный текущий наличный курс по московской кассе не найден; агрегаторные значения в маршруты не попадают." },
  { id: "sdm", name: "СДМ-Банк", status: "official_branch_registry", officialUrl: "https://www.cbr.ru/finorg/foinfo/branches/?id=1315037838564", notes: "В справочник добавлены московские кассы из реестра Банка России. Официальный наличный USD-курс заявлен применимым к московским отделениям, но серверный сайт отдаёт антибот-страницу; котировки не подставляются до устойчивого получения официального тарифа." },
  { id: "bbr", name: "ББР Банк", status: "official_branch_rates", officialUrl: "https://bbr.ru/graphql/", notes: "Официальный GraphQL API возвращает CASH_EXCHANGE USD-покупку/продажу по officeId для московских касс Покровка, Центральный офис и Нахимовский проспект. Наличие USD NexGen заявлено во всех офисах, но точный остаток, комиссия, телефон и график в этом API не раскрыты." },
  { id: "vneshfinbank", name: "Внешфинбанк", status: "official_branch_rates", officialUrl: "https://www.vfbank.ru/rates/all/", notes: "Официальная таблица содержит USD-покупку и продажу по трём московским отделениям; комиссия и наличие требуют отдельного подтверждения." },
  { id: "avangard", name: "Авангард", status: "source_to_verify", notes: "Проверить офисы с наличным USD и branch-specific тарифы." },
  { id: "fora", name: "Фора-Банк", status: "source_to_verify", notes: "Проверить валютные кассы и офисные тарифы." },
  { id: "socium", name: "Социум-Банк", status: "official_branch_rates", officialUrl: "https://socium-bank.ru/exchange/", notes: "Официальная USD-таблица сопоставлена с единственным московским валютным офисом на Ленинградском проспекте; контакты подтверждают кассовый график и телефон. Остаток и комиссии не опубликованы." },
  { id: "professional", name: "Профессионал Банк", status: "source_to_verify", notes: "Проверить индивидуальные условия для крупных сумм и точный офис." },
  { id: "primorye", name: "Приморье", status: "source_to_verify", notes: "Проверить московские офисы и кассовые курсы." },
  { id: "zhivago", name: "Живаго Банк", status: "source_to_verify", notes: "Проверить официальные курсы и наличие USD." },
  { id: "solid", name: "Солид Банк", status: "source_to_verify", notes: "Проверить комиссию по сериям банкнот и офисные курсы." },
  { id: "absolut", name: "Абсолют Банк", status: "source_to_verify", notes: "Проверить валютные кассы и офисные тарифы." },
  { id: "zenit", name: "Банк ЗЕНИТ", status: "source_to_verify", notes: "Проверить отделения с наличным USD." },
  { id: "alfa", name: "Альфа-Банк", status: "source_to_verify", notes: "Проверить клиентские ограничения и кассовые курсы по офисам." },
  { id: "psb", name: "ПСБ", status: "source_to_verify", notes: "Проверить отделения с наличным USD, лимиты и branch-specific курс." },
  { id: "sovcom", name: "Совкомбанк", status: "source_to_verify", notes: "Проверить офисы с наличной валютой; не использовать онлайн-курс." },
  { id: "mts", name: "МТС Банк", status: "source_to_verify", notes: "Проверить кассы и возможность обмена наличного USD." },
  { id: "vtb", name: "ВТБ", status: "source_to_verify", notes: "Отобрать только отделения с подтверждёнными валютными кассами." },
  { id: "gazprombank", name: "Газпромбанк", status: "source_to_verify", notes: "Проверить кассы, клиентские условия и наличие наличных." },
  { id: "rshb", name: "Россельхозбанк", status: "source_to_verify", notes: "Фильтровать только отделения, где реально проводится наличный USD." },
  { id: "sber", name: "Сбербанк", status: "source_to_verify", notes: "Учитывать только подтверждённые валютные кассы." },
  { id: "lantabank", name: "Ланта-Банк", status: "source_to_verify", notes: "Проверить московские кассы и источник курса." },
  { id: "realist", name: "Реалист Банк", status: "source_to_verify", notes: "Проверить курсы по московским офисам и комиссии." },
  { id: "agros", name: "Агророс", status: "source_to_verify", notes: "Проверить московские кассы и тарифы; не переносить региональные условия." },
  { id: "ketovsky", name: "Кетовский коммерческий банк", status: "source_to_verify", notes: "Проверить московский офис и возможность наличного обмена." },
  { id: "sbi", name: "Эс-Би-Ай Банк", status: "source_to_verify", notes: "Проверить доступность наличного обмена USD." },
  { id: "intesa", name: "Банк Интеза", status: "source_to_verify", notes: "Проверить актуальный статус наличных валютных операций." },
  { id: "uralsib", name: "Банк Уралсиб", status: "source_to_verify", notes: "Проверить отделения с наличным USD, сумму и курс кассы." },
  { id: "raiffeisen", name: "Райффайзенбанк", status: "source_to_verify", notes: "Проверить актуальную доступность наличного обмена USD." },
];
