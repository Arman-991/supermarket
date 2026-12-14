export interface DeliveryTrackingCopy {
  arrivingInMins: string;
  arrivingVerySoon: string;
  estimatedArrival: string;
  estClockPrefix: string;
  driverOnTheWay: string;
  onTheWayBadge: string;
  yourLocation: string;
  driverLocationLabel: string;
  driverOnWayEtaFallback: string;
  confirmPickup: string;
  confirmPickupSubtitle: string;
  callDriver: string;
  loadingLiveMap: string;
  gpsTrackingActive: string;
  wakeLockActive: string;
  markDelivered: string;
  driverPortalTitle: string;
  driverPortalSubtitle: string;
  readyForPickupTab: string;
  activeTripsTab: string;
  driverProfileTitle: string;
  driverNamePlaceholder: string;
  driverPhonePlaceholder: string;
  saveDriverProfile: string;
  noOrdersInQueue: string;
  openInMaps: string;
  callCustomer: string;
  pickupSuccessNotice: string;
  deliveredSuccessNotice: string;
  etaMinsShort: string;
}

export const DELIVERY_TRACKING_KU: DeliveryTrackingCopy = {
  arrivingInMins: 'لە نزیکەی ~{mins} خولەکدا دەگات',
  arrivingVerySoon: 'زۆر بە زوویی دەگات!',
  estimatedArrival: 'کاتی گەیشتنی چاوەڕوانکراو',
  estClockPrefix: 'نزیکەی',
  driverOnTheWay: 'شۆفێر لە ڕێگادایە',
  onTheWayBadge: 'لە ڕێگادایە',
  yourLocation: 'شوێنەکەت',
  driverLocationLabel: 'شۆفێری ماتۆڕ',
  driverOnWayEtaFallback: 'شۆفێر لە ڕێگادایە — کاتی گەیشتن ~{mins} خولەک',
  confirmPickup: 'پشتڕاستکردنەوەی هەڵگرتن (دەستپێکردنی گەشت)',
  confirmPickupSubtitle: 'کاتی گەیشتن بە خۆکار هەژمار دەکرێت و کڕیار ئاگادار دەکرێتەوە',
  callDriver: 'پەیوەندی بە شۆفێر',
  loadingLiveMap: 'بارکردنی نەخشەی ڕاستەوخۆی شۆفێر...',
  gpsTrackingActive: 'پەخشی ڕاستەوخۆی GPS چالاکە (هەر ٦ چرکە)',
  wakeLockActive: 'شاشە بە کراوەیی دەمێنێتەوە',
  markDelivered: 'تۆمارکردن وەک گەیەندرا',
  driverPortalTitle: 'ئەپی شۆفێران',
  driverPortalSubtitle: 'هەڵگرتنی داواکاری، هەژمارکردنی کاتی گەیشتن و پەخشی ڕاستەوخۆی شوێن',
  readyForPickupTab: 'ئامادەیە بۆ هەڵگرتن',
  activeTripsTab: 'لە ڕێگادایە',
  driverProfileTitle: 'زانیاری شۆفێر',
  driverNamePlaceholder: 'ناوی شۆفێر (بۆ نموونە: کاروان)',
  driverPhonePlaceholder: 'ژمارەی مۆبایل (0750...)',
  saveDriverProfile: 'پاشەکەوتکردن',
  noOrdersInQueue: 'لە ئێستادا هیچ داواکارییەک لەم لیستەدا نییە.',
  openInMaps: 'کردنەوە لە نەخشە',
  callCustomer: 'پەیوەندی بە کڕیار',
  pickupSuccessNotice: 'گەشت دەستی پێکرد — کاتی گەیشتن ~{mins} خولەک',
  deliveredSuccessNotice: 'داواکاری #{orderNumber} وەک گەیەندرا تۆمارکرا.',
  etaMinsShort: 'خولەک',
};
