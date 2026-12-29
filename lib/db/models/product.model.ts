import { Document, Model, model, models, Schema } from 'mongoose'
import { IProductInput } from '@/types'
import { catalogOrder } from '../../catalog-order'

export interface IProduct extends Document, IProductInput {
  features?: string[]
  inventoryVersion?: number
  allocations?: { order: string; applied: boolean; lines: { quantity: number; size?: string; color?: string; basinSide?: 'left' | 'right' }[] }[]
  catalogPriority?: number
  createdAt: Date
  updatedAt: Date
}

const productSchema = new Schema<IProduct>(
  {
    inventoryVersion: Number,
    allocations: { type: [Schema.Types.Mixed], select: false, default: undefined },
    name: {
      type: String,
      required: true,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
    },

    category: {
      type: String,
      required: true,
    },

    // زیرمجموعه محصول
    // مثال برای سینک:
    // گرانیتی، استیل توکار، سینک های دست ساز
    subCategory: {
      type: String,
      required: false,
    },

    images: [String],

    brand: {
      type: String,
      required: true,
    },

    description: {
      type: String,
      trim: true,
    },

    price: {
      type: Number,
      required: true,
    },

    listPrice: {
      type: Number,
      required: true,
    },

    singleBowlNoDrainer: Boolean,
    rightStock: { type: Number, min: 0 },
    leftStock: { type: Number, min: 0 },
    countInStock: {
      type: Number,
      required: true,
    },

    tags: {
      type: [String],
      default: ['new arrival'],
    },

    colors: {
      type: [String],
      default: ['White', 'Red', 'Black'],
    },

    variants: [
      {
        size: String,
        color: String,
        image: String,
        price: Number,
        listPrice: Number,
        discountPercent: Number,
        usesProductStock: Boolean,
        countInStock: Number,
        _id: false,
      },
    ],

    sizes: {
      type: [String],
      default: ['S', 'M', 'L'],
    },

    avgRating: {
      type: Number,
      required: true,
      default: 0,
    },

    numReviews: {
      type: Number,
      required: true,
      default: 0,
    },

    ratingDistribution: [
      {
        rating: {
          type: Number,
          required: true,
        },
        count: {
          type: Number,
          required: true,
        },
      },
    ],

    sortOrder: Number,
    catalogPriority: Number,
    numSales: {
      type: Number,
      required: true,
      default: 0,
    },

    isPublished: {
      type: Boolean,
      required: true,
      default: false,
    },

    reviews: [
      {
        type: Schema.Types.ObjectId,
        ref: 'Review',
        default: [],
      },
    ],
  },
  {
    timestamps: true,
  }
)

productSchema.index({ isPublished: 1, category: 1, ...catalogOrder }, { name: 'catalog_category_id_order' })
productSchema.index({ isPublished: 1, category: 1, subCategory: 1, ...catalogOrder }, { name: 'catalog_subcategory_id_order' })

const Product =
  (models.Product as Model<IProduct>) ||
  model<IProduct>('Product', productSchema)

export default Product
