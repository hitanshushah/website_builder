import { uploadFile, getPublicUrl, minioConfig } from '../minio/client'
import { getLimits, resolveFolder } from '../utils/uploadRules'

export default defineEventHandler(async (event) => {
  try {
    const formData = await readMultipartFormData(event)
    
    if (!formData || formData.length === 0) {
      throw createError({
        statusCode: 400,
        statusMessage: 'No file uploaded'
      })
    }

    const file = formData[0]
    const username = formData.find(field => field.name === 'username')?.data?.toString()
    const fileType = formData.find(field => field.name === 'fileType')?.data?.toString() || 'image'
    
    if (!username) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Username is required'
      })
    }

    if (!file.data || !file.filename) {
      throw createError({
        statusCode: 400,
        statusMessage: 'Invalid file data'
      })
    }

    const limits = getLimits(fileType)

    if (!limits.allowedTypes.includes(file.type || '')) {
      throw createError({
        statusCode: 400,
        statusMessage: 'File type not allowed for this upload context'
      })
    }

    if (file.data.length > limits.maxSize) {
      throw createError({
        statusCode: 400,
        statusMessage: `File size must be less than ${Math.round(limits.maxSize / 1024 / 1024)}MB`
      })
    }

    // Generate unique filename
    const timestamp = Date.now()
    const folder = resolveFolder(fileType, file.type || '', file.filename)
    const objectName = `${username}/${folder}/${timestamp}_${file.filename}`

    // Upload to MinIO
    await uploadFile(
      minioConfig.bucket,
      objectName,
      file.data,
      file.type || 'application/octet-stream'
    )

    // Generate public URL
    const publicUrl = getPublicUrl(minioConfig.bucket, objectName)

    return {
      success: true,
      url: publicUrl,
      filename: file.filename,
      size: file.data.length,
      type: file.type
    }
  } catch (error: any) {
    console.error('Error uploading file:', error)
    
    if (error.statusCode) {
      throw error
    }
    
    throw createError({
      statusCode: 500,
      statusMessage: 'Failed to upload file'
    })
  }
})
