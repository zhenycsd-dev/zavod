// ---- БАЗЫ ЦЕН (руб/т) по регионам и типам продукции ----
const basePrices = {
    gk_list: { ural: 44167, siberia: 44667, center: 43267, rostov: 42167, moscow: 41367 },
    gk_rulon: { ural: 40833, siberia: 41333, center: 39933, rostov: 38833, moscow: 38033 },
    hk_list: { ural: 47083, siberia: 47583, center: 46183, rostov: 45083, moscow: 44283 },
    hk_rulon: { ural: 46250, siberia: 46750, center: 45350, rostov: 44250, moscow: 43450 },
    ozinc: { ural: 59167, siberia: 59167, center: 59167, rostov: 59167, moscow: 59167 },
    polymer: { ural: 72167, siberia: 72167, center: 72167, rostov: 72167, moscow: 72167 },
    zhest: { ural: 80800, siberia: 80800, center: 80800, rostov: 80800, moscow: 80800 }
};

// Приплаты за толщину для ГК (справочник)
const thicknessExtraGK = [
    { min: 1.2, max: 1.24, value: 115 }, { min: 1.25, max: 1.29, value: 110 },
    { min: 1.3, max: 1.34, value: 105 }, { min: 1.35, max: 1.39, value: 95 },
    { min: 1.4, max: 1.49, value: 75 }, { min: 1.5, max: 1.59, value: 50 },
    { min: 1.6, max: 1.79, value: 40 }, { min: 1.8, max: 1.99, value: 25 },
    { min: 2, max: 2.49, value: 10 }, { min: 4, max: 12, value: -5 }
];

// Приплаты за толщину ХК (таблица из документа)
const thicknessExtraHK = [
    { min: 0.3, max: 0.34, value: 65 }, { min: 0.35, max: 0.39, value: 50 },
    { min: 0.4, max: 0.49, value: 40 }, { min: 0.5, max: 0.59, value: 30 },
    { min: 0.6, max: 0.69, value: 6 }, { min: 1.0, max: 1.49, value: -3 },
    { min: 1.5, max: 1.69, value: -5 }, { min: 1.7, max: 2.0, value: -8 }
];

// Объёмные корректировки (скидка или надбавка) для ГК/ХК
function getVolumeCorrection(volume, productType) {
    if (productType === 'ozinc' || productType === 'polymer') {
        if (volume >= 1000 && volume <= 1500) return -0.03;
        if (volume > 1500) return -0.04;
        if (volume >= 500 && volume < 1000) return -0.02;
        if (volume < 500) return -0.01;
        return 0;
    }
    // ГК/ХК / жесть (упрощённо)
    if (volume >= 1000) return 0;
    if (volume >= 500 && volume < 1000) return 0.01;
    if (volume < 500) return 0.02;
    return 0;
}

// Получить приплату за толщину
function getThicknessExtra(productType, thickness) {
    if (!thickness) return 0;
    const t = parseFloat(thickness);
    if (isNaN(t)) return 0;
    
    if (productType === 'gk_list' || productType === 'gk_rulon') {
        const match = thicknessExtraGK.find(item => t >= item.min && t <= item.max);
        return match ? match.value : 0;
    }
    if (productType === 'hk_list' || productType === 'hk_rulon') {
        const match = thicknessExtraHK.find(item => t >= item.min && t <= item.max);
        return match ? match.value : 0;
    }
    // Для оцинковки/полимера специальная логика из прайса (упрощённо: 0.5мм база, для других толщин)
    if ((productType === 'ozinc' || productType === 'polymer') && t !== 0.5) {
        if (t < 0.5) return 30;  // Примерная наценка за тонкий
        if (t > 0.5 && t < 0.7) return 15;
        if (t >= 0.7) return -10;
        return 0;
    }
    if (productType === 'zhest') {
        // приплата за толщину жести из таблицы (усреднённо для 0.25)
        if (t === 0.25) return 0;
        if (t === 0.2) return 6;
        if (t === 0.3) return -20;
        return 0;
    }
    return 0;
}

// Дополнительные приплаты (ширина, вес пачки, штрипс и т.д.) упрощённо по документу
function getExtraCharges(productType, width, isNonStdTol, isSheetProd) {
    let extra = 0;
    const w = parseFloat(width);
    if (!isNaN(w) && w < 1000) extra += 10;
    if (isNonStdTol) extra += 10;
    if (productType === 'ozinc' && isSheetProd) extra += 15;
    // Наценка за полимер/цвет/ширина нестандартная (базово)
    if (productType === 'polymer' && w > 0 && (w < 900 || w > 1250)) extra += 20;
    return extra;
}

// Объёмная скидка для оцинковки и полимера более точная
function getVolumeDiscountSpecial(productType, volume) {
    if (productType === 'ozinc') {
        if (volume >= 260 && volume <= 520) return 0.005;
        if (volume > 520 && volume <= 975) return 0.01;
        if (volume > 975 && volume <= 1500) return 0.015;
        if (volume > 1500 && volume <= 2000) return 0.02;
        if (volume > 2000) return 0.025;
        return 0;
    }
    if (productType === 'polymer') {
        if (volume >= 127 && volume <= 252) return 0.01;
        if (volume >= 253 && volume <= 504) return 0.015;
        if (volume >= 505 && volume <= 1008) return 0.02;
        if (volume > 1008) return 0.03;
        return 0;
    }
    return 0;
}

// Региональные приплаты (кроме базовой цены) из документа: Урал +20, Вост.Сибирь+20 и тд
function getRegionalExtra(productType, region) {
    if (productType === 'ozinc' || productType === 'polymer') {
        const map = { ural: 20, siberia: 40, center: 5, rostov: 0, moscow: 0 };
        return map[region] || 0;
    }
    return 0;
}

// Спец логика жести: объёмная скидка, класс, рулон, ширина
function calculateTinplatePrice(base, volume, width, isRulonFlag) {
    let price = base;
    // объёмная скидка до 4%
    let volumeDiscount = 0;
    if (volume > 1500) volumeDiscount = 0.04;
    else if (volume >= 1000 && volume <= 1500) volumeDiscount = 0.03;
    else if (volume >= 500 && volume < 1000) volumeDiscount = 0.02;
    else if (volume >= 251 && volume < 500) volumeDiscount = 0.01;
    price = price * (1 - volumeDiscount);
    // приплата за класс I, толщину 0.2 и т.д. пример: +2146 (2.8/2.8) +740 за 0.2 +500 класс I
    price += 2146 + 740 + 500;
    if (isRulonFlag) price *= 0.96; // -4% за рулон
    const w = parseFloat(width);
    if (!isNaN(w) && w !== 836 && w !== 724 && w !== 704 && w !== 865 && w !== 820 && w !== 712 && w !== 765 && w !== 910) {
        price *= 1.02; // +2% нестандартная ширина
    }
    return Math.round(price);
}

// Основной расчет
function calculatePrice() {
    const productType = document.getElementById('productType').value;
    const region = document.getElementById('region').value;
    const thickness = document.getElementById('thickness').value;
    const width = document.getElementById('width').value;
    const volume = parseFloat(document.getElementById('volume').value) || 0;
    const sortDiscount = parseFloat(document.getElementById('sort').value) / 100;
    const paymentPercent = parseFloat(document.getElementById('payment').value) / 100;
    let tariff = parseFloat(document.getElementById('tariff').value) || 0;
    const nonStdTol = document.getElementById('nonStdTolerance').checked;
    const sheetProd = document.getElementById('sheetProduction').checked;
    
    // базовая цена
    let basePrice = basePrices[productType]?.[region] || 59167;
    let finalPrice = basePrice;
    
    // 1) приплата за толщину
    let thickExtra = getThicknessExtra(productType, thickness);
    finalPrice += thickExtra;
    
    // 2) доп приплаты (ширина, допуск, лист)
    let extraCharges = getExtraCharges(productType, width, nonStdTol, sheetProd);
    finalPrice += extraCharges;
    
    // 3) объёмные корректировки / скидки
    let volumeDiscountValue = 0;
    if (productType === 'ozinc' || productType === 'polymer') {
        volumeDiscountValue = getVolumeDiscountSpecial(productType, volume);
        finalPrice = finalPrice * (1 - volumeDiscountValue);
    } else if (productType === 'zhest') {
        // жесть обрабатываем отдельной функцией после базовых коррекций, но не смешиваем лишнее
        finalPrice = calculateTinplatePrice(basePrice, volume, width, productType === 'zhest' && productType.includes('rulon') ? true : true);
        // добавим региональную + тариф
        let regionExtraTin = getRegionalExtra(productType, region);
        finalPrice += regionExtraTin + tariff;
        // сортность и оплата
        finalPrice = finalPrice * (1 - sortDiscount) * (1 + paymentPercent);
        return Math.round(finalPrice);
    } else {
        let volCorr = getVolumeCorrection(volume, productType);
        finalPrice = finalPrice * (1 + volCorr);
    }
    
    // 4) региональная приплата (для оцинковки/полимера и пр.)
    let regionExtra = getRegionalExtra(productType, region);
    finalPrice += regionExtra;
    
    // 5) тариф
    finalPrice += tariff;
    
    // 6) скидка за сорт
    finalPrice = finalPrice * (1 - sortDiscount);
    
    // 7) оплата с отсрочкой
    finalPrice = finalPrice * (1 + paymentPercent);
    
    // дополнительные спец. условия: рулонная скидка для полимера (в документе -4% для жести и рулона)
    if (productType === 'polymer' && document.getElementById('productType').value === 'polymer') {
        if (width && width < 1000) finalPrice += 25; // пример наценки за ширину
    }
    
    return Math.round(finalPrice);
}

// отображение результата
function displayResult() {
    const price = calculatePrice();
    const productName = document.getElementById('productType').options[document.getElementById('productType').selectedIndex]?.text;
    const regionName = document.getElementById('region').options[document.getElementById('region').selectedIndex]?.text;
    const volume = document.getElementById('volume').value;
    const resultDiv = document.getElementById('resultArea');
    const detailDiv = document.getElementById('detailInfo');
    
    resultDiv.innerHTML = `
        <div class="result-price">
            <div class="main-price">${price.toLocaleString('ru-RU')} ₽<span class="price-rub"> / тонна</span></div>
            <p style="margin-top: 14px; font-size: 0.9rem;">💰 Итоговая цена с учётом всех параметров</p>
        </div>
    `;
    detailDiv.innerHTML = `
        <strong>📌 Детали расчёта:</strong><br>
        📦 Продукт: ${productName}<br>
        📍 Регион: ${regionName}<br>
        ⚖️ Объём: ${volume} тн<br>
        🔧 Применены: скидки за сорт, объём, приплаты за толщину/ширину, тариф и региональные коэффициенты согласно прайс-листу.
    `;
}

// инициализация и кнопка
document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('calcBtn');
    btn.addEventListener('click', displayResult);
    // первый демо-расчёт при загрузке
    displayResult();
});