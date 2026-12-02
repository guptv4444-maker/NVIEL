import { ProductIdeaItem } from '../types';
import leatherToteImg from '../assets/images/leather_tote_bag_1795481621274.jpg';
import leatherSatchelImg from '../assets/images/leather_messenger_satchel_1795481622228.jpg';
import leatherDuffleImg from '../assets/images/leather_duffle_bag_1795481623300.jpg';
import macrameBagImg from '../assets/images/macrame_shoulder_bag_1795481623416.jpg';
import juteShopperImg from '../assets/images/jute_shopper_bag_1795481623756.jpg';
import jacquardSlingImg from '../assets/images/jacquard_crossbody_sling_1795481623659.jpg';
import handpaintedTeeImg from '../assets/images/handpainted_oversized_tee_1795481624861.jpg';
import oceanResinClockImg from '../assets/images/ocean_resin_clock_1795481625798.jpg';
import charcoalPortraitImg from '../assets/images/charcoal_memorial_portrait_1795481625926.jpg';
import pressedFloralCaseImg from '../assets/images/pressed_floral_case_1795481647275.jpg';

export const PRODUCT_IDEAS_CATALOG: ProductIdeaItem[] = [
  {
    id: 'prod-leather-1',
    productName: 'Full Grain Handstitched Leather Tote Bag',
    category: 'Leather Bags & Goods',
    subCategory: 'Leather Totes & Handbags',
    description: 'Custom handcrafted genuine full-grain leather tote bag with brass hardware, laptop divider, inner zip pocket, and custom embossed initials.',
    imageUrl: leatherToteImg,
    suggestedBudget: 2800,
    estimatedDays: 6,
    popularTags: ['GenuineLeather', 'Handstitched', 'CustomInitials', 'WorkTote'],
    materialsSuggested: 'Genuine tan/brown full-grain leather, antique brass rivets, YKK zippers'
  },
  {
    id: 'prod-leather-2',
    productName: 'Handcrafted Leather Crossbody Messenger Satchel',
    category: 'Leather Bags & Goods',
    subCategory: 'Crossbody & Satchels',
    description: 'Vintage styled hand-stitched leather messenger satchel with magnetic snap closures, adjustable shoulder strap, and phone slot.',
    imageUrl: leatherSatchelImg,
    suggestedBudget: 2400,
    estimatedDays: 5,
    popularTags: ['MessengerBag', 'LeatherCraft', 'UnisexSatchel'],
    materialsSuggested: 'Vegetable-tanned dark brown leather, waxed thread stitch'
  },
  {
    id: 'prod-leather-3',
    productName: 'Custom Leather Travel Duffle & Gym Bag',
    category: 'Leather Bags & Goods',
    subCategory: 'Travel & Duffles',
    description: 'Spacious hand-crafted leather weekender duffle bag with shoe compartment, reinforced handles, and personalized name tag.',
    imageUrl: leatherDuffleImg,
    suggestedBudget: 3800,
    estimatedDays: 7,
    popularTags: ['WeekenderBag', 'LeatherDuffle', 'PersonalizedTravel'],
    materialsSuggested: 'Distressed oil-pull leather, heavy cotton canvas lining'
  },
  {
    id: 'prod-woven-1',
    productName: 'Handmade Bohemian Woven Macrame Shoulder Bag',
    category: 'Woven & Handloomed Bags',
    subCategory: 'Macrame & Crochet Bags',
    description: 'Boho style hand-woven cotton cord macrame shoulder tote bag with bamboo ring handles, inner cloth pouch lining, and fringe tassels.',
    imageUrl: macrameBagImg,
    suggestedBudget: 1400,
    estimatedDays: 4,
    popularTags: ['BohoWoven', 'MacrameTote', 'HandmadeBag'],
    materialsSuggested: 'Organic cotton cord, natural bamboo handles, linen lining'
  },
  {
    id: 'prod-woven-2',
    productName: 'Handloomed Jute & Cotton Market Shopper Bag',
    category: 'Woven & Handloomed Bags',
    subCategory: 'Handloom & Jute Bags',
    description: 'Eco-friendly handloomed woven jute shopper bag with hand-painted ethnic border, vegan leather handles, and magnetic latch.',
    imageUrl: juteShopperImg,
    suggestedBudget: 950,
    estimatedDays: 3,
    popularTags: ['HandloomJute', 'EcoShopper', 'EthnicWoven'],
    materialsSuggested: 'Raw golden jute fiber, handloomed cotton, faux/real leather trim'
  },
  {
    id: 'prod-woven-3',
    productName: 'Jacquard Woven Patterned Crossbody Slings',
    category: 'Woven & Handloomed Bags',
    subCategory: 'Crossbody Slings',
    description: 'Vibrant ethnic jacquard woven tapestry crossbody sling bag with brass buckle strap and pom-pom key charm.',
    imageUrl: jacquardSlingImg,
    suggestedBudget: 1100,
    estimatedDays: 4,
    popularTags: ['JacquardWoven', 'SlingBag', 'TapestryBag'],
    materialsSuggested: 'Woven tapestry cloth, heavy cotton strap, brass fittings'
  },
  {
    id: 'prod-apparel-1',
    productName: 'Hand-painted Oversized Denim / Cotton Tee',
    category: 'Personalized Clothing',
    subCategory: 'Hand-painted Apparel',
    description: 'Custom hand-painted oversized t-shirt or jacket with waterproof fabric paints and personalized artwork on back.',
    imageUrl: handpaintedTeeImg,
    suggestedBudget: 1500,
    estimatedDays: 4,
    popularTags: ['CustomTee', 'HandpaintedApparel', 'Streetwear'],
    materialsSuggested: '240GSM Bio-washed cotton, acrylic fabric paints'
  },
  {
    id: 'prod-resin-1',
    productName: 'Custom Ocean Wave Resin Wall Clock',
    category: 'Resin Art',
    subCategory: 'Resin Wall Decor',
    description: 'Hand-cast resin ocean beach clock with real sand, crashing turquoise wave cells, and silent quartz brass hands.',
    imageUrl: oceanResinClockImg,
    suggestedBudget: 2800,
    estimatedDays: 5,
    popularTags: ['ResinClock', 'OceanArt', 'HomeDecor'],
    materialsSuggested: 'Epoxy resin, MDF wood base, beach sand, quartz movement'
  },
  {
    id: 'prod-sketch-1',
    productName: 'Hand-drawn Charcoal Memorial Portrait',
    category: 'Sketches',
    subCategory: 'Pencil & Charcoal Portrait',
    description: 'Hyper-realistic hand-drawn charcoal pencil portrait from vintage or modern family photographs on A3 paper.',
    imageUrl: charcoalPortraitImg,
    suggestedBudget: 1800,
    estimatedDays: 5,
    popularTags: ['CharcoalPortrait', 'MemorialArt', 'HandDrawn'],
    materialsSuggested: 'Faber-Castell charcoal pencils, 220GSM cartridge paper'
  },
  {
    id: 'prod-phone-1',
    productName: 'Pressed Floral Resin iPhone / Samsung Case',
    category: 'Personalized Phone Cases',
    subCategory: 'Resin Floral Cover',
    description: 'Crystal clear shockproof phone case embedded with real preserved dried flowers, gold foil flakes, and custom initials.',
    imageUrl: pressedFloralCaseImg,
    suggestedBudget: 850,
    estimatedDays: 3,
    popularTags: ['FloralResinCase', 'CustomPhoneCover', 'PressedFlowers'],
    materialsSuggested: 'UV resistant epoxy, real dried daisies/roses, TPU case base'
  }
];
